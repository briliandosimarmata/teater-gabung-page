import path from "node:path";
import { Worker } from "node:worker_threads";
import { randomUUID } from "node:crypto";
import { mkdir, rm, lstat } from "node:fs/promises";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { database, type DbConnection } from "./database.ts";
import { config } from "./config.ts";
import { HttpError } from "./security.ts";
import { assertCMSWrite, contentRevision, CMSStateError } from "./cms-state.ts";
import {
  ARCHIVE_LIMITS,
  diskSpace,
  currentCounts,
  type ArchiveSummary,
} from "./site-archive.ts";
export type TransferRow = {
  id: string;
  admin_id: string;
  kind: "backup" | "restore";
  status: string;
  message: string;
  summary: string | null;
  expected_revision: string | null;
  safety_id: string | null;
  created_at: string;
  expires_at: number;
  active_slot: number | null;
};
type Runtime = { initialization?: Promise<void>; workers: Map<string, Worker> };
const globalRuntime = globalThis as typeof globalThis & {
  teaterTransfers?: Runtime;
};
const runtime: Runtime = (globalRuntime.teaterTransfers ??= {
  workers: new Map(),
});
export const transferRoot = () => path.join(config().dataDir, "transfers");
export const transferDir = (id: string) => {
  if (!/^[a-f0-9-]{36}$/.test(id))
    throw new HttpError(404, "Pekerjaan tidak ditemukan.");
  return path.join(transferRoot(), id);
};
export async function initializeTransfers() {
  const db = database();
  await mkdir(transferRoot(), { recursive: true, mode: 0o700 });
  if (!runtime.initialization) {
    runtime.initialization = db.transaction(async tx => {
      await tx.run("UPDATE site_transfers SET status='failed',message='Proses terhenti saat aplikasi dimulai ulang. Buat pekerjaan baru.',active_slot=NULL WHERE status IN ('queued','running','uploading')");
      await clearInvalidSafetyIds(tx);
      await tx.run("DELETE FROM app_meta WHERE `key`='cms_maintenance'");
    }, 'cms').catch(error => { runtime.initialization = undefined; throw error; });
  }
  await runtime.initialization;
  const expired = await db.all<{id:string}>("SELECT id FROM site_transfers WHERE expires_at<? AND active_slot IS NULL AND status!=?", Date.now(), "expired");
  for (const job of expired) {
    await rm(transferDir(job.id), { recursive: true, force: true });
    await db.run("UPDATE site_transfers SET status='expired',message='Berkas kedaluwarsa. Buat cadangan atau unggah kembali.',summary=NULL WHERE id=?", job.id);
  }
}

async function clearInvalidSafetyIds(tx: DbConnection, id: string | null = null) {
  await tx.run(`UPDATE site_transfers AS job
    LEFT JOIN site_transfers AS safety ON safety.id=job.safety_id AND safety.status='ready'
    SET job.safety_id=NULL
    WHERE job.safety_id IS NOT NULL AND safety.id IS NULL${id === null ? '' : ' AND job.id=?'}`, ...(id === null ? [] : [id]));
}

export async function ownedTransfer(db: DbConnection, id: string, adminId: string) {
  transferDir(id);
  const row = await db.one<TransferRow>("SELECT * FROM site_transfers WHERE id=? AND admin_id=?", id, adminId);
  if (!row) throw new HttpError(404, "Pekerjaan tidak ditemukan.");
  if (row.expires_at < Date.now() || row.status === "expired")
    throw new HttpError(410, "Cadangan kedaluwarsa setelah 24 jam.");
  return row;
}
export function publicTransfer(row: TransferRow) {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    message: row.message,
    summary: row.summary ? (JSON.parse(row.summary) as ArchiveSummary) : null,
    expectedRevision: row.expected_revision,
    safetyId: row.safety_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    downloadUrl:
      row.kind === "backup" && row.status === "ready"
        ? "/api/admin/transfers/" + row.id + "/download"
        : null,
  };
}
export async function newTransfer(
  db: DbConnection,
  adminId: string,
  kind: "backup" | "restore",
  status = "queued",
) {
  const id = randomUUID();
  try {
    await db.run("INSERT INTO site_transfers (id,admin_id,kind,status,message,active_slot,created_at,expires_at) VALUES (?,?,?,?,?,1,?,?)",
      id,
      adminId,
      kind,
      status,
      kind === "backup" ? "Menyiapkan cadangan…" : "Menerima berkas…",
      new Date().toISOString(),
      Date.now() + 24 * 60 * 60 * 1000,
    );
  } catch (e) {
    if (await db.one("SELECT id FROM site_transfers WHERE active_slot=1"))
      throw new CMSStateError(
        423,
        "Ada proses cadangan atau pemulihan lain. Tunggu sampai selesai.",
        "CMS_BUSY",
      );
    throw e;
  }
  return id;
}
export async function startTransfer(
  id: string,
  operation: "backup" | "validate" | "apply",
) {
  const workerFile = path.resolve("dist/site-transfer-worker.cjs");
  if (!existsSync(workerFile)) {
    await database()
      .run("UPDATE site_transfers SET status='failed',active_slot=NULL,message=? WHERE id=?",
        "Worker belum dibangun. Jalankan pnpm worker:build lalu coba kembali.",
        id,
      );
    throw new HttpError(503, "Worker belum tersedia.");
  }
  const worker = new Worker(workerFile, {
    workerData: {
      id,
      operation,
      config: config(),
      publicRoot: path.resolve("public"),
    },
  });
  runtime.workers.set(id, worker);
  const failed = async () => {
    await database().transaction(async tx => {
      await tx.run("UPDATE site_transfers AS safety JOIN site_transfers AS job ON job.safety_id=safety.id SET safety.status='failed',safety.message='Cadangan pengaman terputus. Buat pekerjaan baru.' WHERE job.id=? AND safety.status='running'", id);
      await clearInvalidSafetyIds(tx, id);
      await tx.run("UPDATE site_transfers SET status='failed',active_slot=NULL,message=? WHERE id=? AND active_slot=1", "Proses terhenti. Konten yang telah tersimpan tetap tersedia; buat pekerjaan baru.", id);
      await tx.run("DELETE FROM app_meta WHERE `key`='cms_maintenance' AND value=?", id);
    }, 'cms');
  };
  worker.once("error", () => console.error('Pekerja transfer gagal.'));
  worker.once("exit", () => {
    runtime.workers.delete(id);
    void failed().catch(() => console.error('Status transfer belum dapat dibersihkan.'));
  });
  worker.unref();
}
export async function createBackup(adminId: string, generation: string | null) {
  await initializeTransfers();
  const db = database();
  const id = await db.transaction(async tx => {
    await assertCMSWrite(tx, generation);
    return newTransfer(tx, adminId, 'backup');
  }, 'cms');
  await startTransfer(id, 'backup');
  return publicTransfer(await ownedTransfer(db, id, adminId));
}
export async function uploadRestore(request: Request, adminId: string) {
  await initializeTransfers();
  const db = database();
  await assertCMSWrite(db, request.headers.get("x-cms-generation"));
  if (request.headers.get("content-type")?.split(";")[0] !== "application/zip")
    throw new HttpError(415, "Unggah berkas ZIP website.");
  if (!request.body) throw new HttpError(400, "Pilih berkas ZIP.");
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > ARCHIVE_LIMITS.zip)
    throw new HttpError(413, "ZIP maksimal 1 GB.");
  const id = await db.transaction(async tx => {
    await assertCMSWrite(tx, request.headers.get('x-cms-generation'));
    return newTransfer(tx, adminId, 'restore', 'uploading');
  }, 'cms');
  const directory = transferDir(id);
  try {
    await mkdir(directory, { mode: 0o700 });
    await diskSpace(directory, declared || ARCHIVE_LIMITS.zip);
    let bytes = 0;
    const bounded = new Transform({
      transform(chunk, _encoding, cb) {
        bytes += chunk.length;
        cb(
          bytes > ARCHIVE_LIMITS.zip
            ? new HttpError(413, "ZIP maksimal 1 GB.")
            : null,
          chunk,
        );
      },
    });
    await pipeline(
      Readable.fromWeb(
        request.body as import("node:stream/web").ReadableStream,
      ),
      bounded,
      createWriteStream(path.join(directory, "uploaded.zip"), {
        flags: "wx",
        mode: 0o600,
      }),
      { signal: request.signal },
    );
    if (!bytes) throw new HttpError(400, "Berkas kosong.");
    await assertCMSWrite(db, request.headers.get("x-cms-generation"));
    await db.run("UPDATE site_transfers SET status='queued',message='Memeriksa ZIP…' WHERE id=?", id);
    await startTransfer(id, "validate");
    return publicTransfer(await ownedTransfer(db, id, adminId));
  } catch (e) {
    await db.run("UPDATE site_transfers SET status='failed',active_slot=NULL,message='Unggahan gagal. Unggah kembali.' WHERE id=?", id);
    await rm(directory, { recursive: true, force: true });
    throw e;
  }
}
export async function reviewRestore(id: string, adminId: string, generation: string | null) {
  return database().transaction(async tx => {
    await assertCMSWrite(tx, generation);
    const row = await ownedTransfer(tx, id, adminId);
    if (row.kind !== 'restore' || !['ready_review', 'needs_review'].includes(row.status) || !row.summary)
      throw new HttpError(409, 'Cadangan belum siap ditinjau.');
    const summary = JSON.parse(row.summary) as ArchiveSummary;
    summary.before = await currentCounts(tx);
    const revision = await contentRevision(tx);
    await tx.run("UPDATE site_transfers SET summary=?,expected_revision=?,status='ready_review',message='Periksa ringkasan sebelum memulihkan.' WHERE id=?", JSON.stringify(summary), revision, id);
    return publicTransfer(await ownedTransfer(tx, id, adminId));
  }, 'cms');
}
export async function applyRestore(id: string, adminId: string, generation: string | null, revision: string) {
  const db = database();
  await db.transaction(async tx => {
    await assertCMSWrite(tx, generation);
    const row = await ownedTransfer(tx, id, adminId);
    if (row.kind !== 'restore' || row.status !== 'ready_review') throw new HttpError(409, 'Tinjau cadangan terlebih dahulu.');
    if (row.expected_revision !== revision || await contentRevision(tx) !== revision)
      throw new CMSStateError(409, 'Konten website berubah. Tekan Tinjau ulang sebelum memulihkan.', 'VERSION_CONFLICT');
    if (await tx.one('SELECT id FROM site_transfers WHERE active_slot=1'))
      throw new CMSStateError(423, 'Ada proses lain. Tunggu sebentar.', 'CMS_BUSY');
    await tx.run("UPDATE site_transfers SET active_slot=1,status='queued',message='Membuat cadangan pengaman…' WHERE id=?", id);
  }, 'cms');
  await startTransfer(id, 'apply');
  return publicTransfer(await ownedTransfer(db, id, adminId));
}
export async function downloadTransfer(id: string, adminId: string) {
  const row = await ownedTransfer(database(), id, adminId);
  if (row.kind !== "backup" || row.status !== "ready")
    throw new HttpError(409, "Cadangan belum siap diunduh.");
  const file = path.join(transferDir(id), "website.zip");
  const stat = await lstat(file);
  if (!stat.isFile())
    throw new HttpError(410, "Berkas tidak tersedia. Buat cadangan baru.");
  return new Response(
    Readable.toWeb(createReadStream(file)) as ReadableStream,
    {
      headers: {
        "Content-Type": "application/zip",
        "Content-Length": String(stat.size),
        "Content-Disposition": `attachment; filename="teater-gabung-${row.created_at.slice(0, 10)}-${id.slice(0, 8)}.zip"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
