import path from "node:path";
import { Worker } from "node:worker_threads";
import { randomUUID } from "node:crypto";
import { mkdir, rm, lstat } from "node:fs/promises";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { database, type Sqlite } from "./database.ts";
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
type Runtime = { initialized: boolean; workers: Map<string, Worker> };
const globalRuntime = globalThis as typeof globalThis & {
  teaterTransfers?: Runtime;
};
const runtime = (globalRuntime.teaterTransfers ??= {
  initialized: false,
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
  if (!runtime.initialized) {
    db.transaction(() => {
      db.prepare(
        "UPDATE site_transfers SET status='failed',message='Proses terhenti saat aplikasi dimulai ulang. Buat pekerjaan baru.',active_slot=NULL WHERE status IN ('queued','running','uploading')",
      ).run();
      db.prepare(
        "UPDATE site_transfers SET safety_id=NULL WHERE safety_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM site_transfers safety WHERE safety.id=site_transfers.safety_id AND safety.status='ready')",
      ).run();
      db.prepare("DELETE FROM app_meta WHERE key='cms_maintenance'").run();
    }).immediate();
    runtime.initialized = true;
  }
  const expired = db
    .prepare(
      "SELECT id FROM site_transfers WHERE expires_at<? AND active_slot IS NULL AND status!=?",
    )
    .all(Date.now(), "expired") as { id: string }[];
  for (const job of expired) {
    await rm(transferDir(job.id), { recursive: true, force: true });
    db.prepare(
      "UPDATE site_transfers SET status='expired',message='Berkas kedaluwarsa. Buat cadangan atau unggah kembali.',summary=NULL WHERE id=?",
    ).run(job.id);
  }
}
export function ownedTransfer(db: Sqlite, id: string, adminId: string) {
  transferDir(id);
  const row = db
    .prepare("SELECT * FROM site_transfers WHERE id=? AND admin_id=?")
    .get(id, adminId) as TransferRow | undefined;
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
export function newTransfer(
  db: Sqlite,
  adminId: string,
  kind: "backup" | "restore",
  status = "queued",
) {
  const id = randomUUID();
  try {
    db.prepare(
      "INSERT INTO site_transfers (id,admin_id,kind,status,message,active_slot,created_at,expires_at) VALUES (?,?,?,?,?,1,?,?)",
    ).run(
      id,
      adminId,
      kind,
      status,
      kind === "backup" ? "Menyiapkan cadangan…" : "Menerima berkas…",
      new Date().toISOString(),
      Date.now() + 24 * 60 * 60 * 1000,
    );
  } catch (e) {
    if (db.prepare("SELECT id FROM site_transfers WHERE active_slot=1").get())
      throw new CMSStateError(
        423,
        "Ada proses cadangan atau pemulihan lain. Tunggu sampai selesai.",
        "CMS_BUSY",
      );
    throw e;
  }
  return id;
}
export function startTransfer(
  id: string,
  operation: "backup" | "validate" | "apply",
) {
  const workerFile = path.resolve("dist/site-transfer-worker.cjs");
  if (!existsSync(workerFile)) {
    database()
      .prepare(
        "UPDATE site_transfers SET status='failed',active_slot=NULL,message=? WHERE id=?",
      )
      .run(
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
  const failed = () => {
    const db = database();
    db.transaction(() => {
      db.prepare(
        "UPDATE site_transfers SET status='failed',message='Cadangan pengaman terputus. Buat pekerjaan baru.' WHERE id=(SELECT safety_id FROM site_transfers WHERE id=?) AND status='running'",
      ).run(id);
      db.prepare(
        "UPDATE site_transfers SET safety_id=NULL WHERE id=? AND safety_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM site_transfers safety WHERE safety.id=site_transfers.safety_id AND safety.status='ready')",
      ).run(id);
      db.prepare(
        "UPDATE site_transfers SET status='failed',active_slot=NULL,message=? WHERE id=? AND active_slot=1",
      ).run(
        "Proses terhenti. Konten yang telah tersimpan tetap tersedia; buat pekerjaan baru.",
        id,
      );
      db.prepare(
        "DELETE FROM app_meta WHERE key='cms_maintenance' AND value=?",
      ).run(id);
    }).immediate();
  };
  worker.once("error", failed);
  worker.once("exit", () => {
    runtime.workers.delete(id);
    failed();
  });
  worker.unref();
}
export async function createBackup(adminId: string, generation: string | null) {
  await initializeTransfers();
  const db = database();
  assertCMSWrite(db, generation);
  const id = newTransfer(db, adminId, "backup");
  startTransfer(id, "backup");
  return publicTransfer(ownedTransfer(db, id, adminId));
}
export async function uploadRestore(request: Request, adminId: string) {
  await initializeTransfers();
  const db = database();
  assertCMSWrite(db, request.headers.get("x-cms-generation"));
  if (request.headers.get("content-type")?.split(";")[0] !== "application/zip")
    throw new HttpError(415, "Unggah berkas ZIP website.");
  if (!request.body) throw new HttpError(400, "Pilih berkas ZIP.");
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > ARCHIVE_LIMITS.zip)
    throw new HttpError(413, "ZIP maksimal 1 GB.");
  const id = newTransfer(db, adminId, "restore", "uploading");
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
    assertCMSWrite(db, request.headers.get("x-cms-generation"));
    db.prepare(
      "UPDATE site_transfers SET status='queued',message='Memeriksa ZIP…' WHERE id=?",
    ).run(id);
    startTransfer(id, "validate");
    return publicTransfer(ownedTransfer(db, id, adminId));
  } catch (e) {
    db.prepare(
      "UPDATE site_transfers SET status='failed',active_slot=NULL,message='Unggahan gagal. Unggah kembali.' WHERE id=?",
    ).run(id);
    await rm(directory, { recursive: true, force: true });
    throw e;
  }
}
export function reviewRestore(
  id: string,
  adminId: string,
  generation: string | null,
) {
  const db = database();
  assertCMSWrite(db, generation);
  return db
    .transaction(() => {
      const row = ownedTransfer(db, id, adminId);
      if (
        row.kind !== "restore" ||
        !["ready_review", "needs_review"].includes(row.status) ||
        !row.summary
      )
        throw new HttpError(409, "Cadangan belum siap ditinjau.");
      const summary = JSON.parse(row.summary) as ArchiveSummary;
      summary.before = currentCounts(db);
      const revision = contentRevision(db);
      db.prepare(
        "UPDATE site_transfers SET summary=?,expected_revision=?,status='ready_review',message='Periksa ringkasan sebelum memulihkan.' WHERE id=?",
      ).run(JSON.stringify(summary), revision, id);
      return publicTransfer(ownedTransfer(db, id, adminId));
    })
    .immediate();
}
export function applyRestore(
  id: string,
  adminId: string,
  generation: string | null,
  revision: string,
) {
  const db = database();
  assertCMSWrite(db, generation);
  db.transaction(() => {
    assertCMSWrite(db, generation);
    const row = ownedTransfer(db, id, adminId);
    if (row.kind !== "restore" || row.status !== "ready_review")
      throw new HttpError(409, "Tinjau cadangan terlebih dahulu.");
    if (row.expected_revision !== revision || contentRevision(db) !== revision)
      throw new CMSStateError(
        409,
        "Konten website berubah. Tekan Tinjau ulang sebelum memulihkan.",
        "VERSION_CONFLICT",
      );
    if (db.prepare("SELECT id FROM site_transfers WHERE active_slot=1").get())
      throw new CMSStateError(
        423,
        "Ada proses lain. Tunggu sebentar.",
        "CMS_BUSY",
      );
    db.prepare(
      "UPDATE site_transfers SET active_slot=1,status='queued',message='Membuat cadangan pengaman…' WHERE id=?",
    ).run(id);
  }).immediate();
  startTransfer(id, "apply");
  return publicTransfer(ownedTransfer(db, id, adminId));
}
export async function downloadTransfer(id: string, adminId: string) {
  const row = ownedTransfer(database(), id, adminId);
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
