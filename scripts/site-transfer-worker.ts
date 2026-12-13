import { workerData } from "node:worker_threads";
import { mkdir, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { openDatabase } from "../lib/database.ts";
import {
  createArchive,
  extractArchive,
  applyArchive,
  currentCounts,
} from "../lib/site-archive.ts";
import { contentRevision, CMSStateError } from "../lib/cms-state.ts";
import type { TransferRow } from "../lib/site-transfers.ts";
const {
  id,
  operation,
  config: cfg,
  publicRoot,
} = workerData as {
  id: string;
  operation: "backup" | "validate" | "apply";
  config: {
    database: string;
    uploads: string;
    dataDir: string;
    origin: string;
  };
  publicRoot: string;
};
const db = openDatabase(cfg.database);
const directory = path.join(cfg.dataDir, "transfers", id);
const stage = path.join(directory, "stage");
const job = () =>
  db.prepare("SELECT * FROM site_transfers WHERE id=?").get(id) as TransferRow;
const release = () =>
  db
    .prepare("DELETE FROM app_meta WHERE key='cms_maintenance' AND value=?")
    .run(id);
const maintain = () =>
  db
    .prepare(
      "INSERT INTO app_meta (key,value) VALUES ('cms_maintenance',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    )
    .run(id);
async function run() {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  db.prepare("UPDATE site_transfers SET status='running' WHERE id=?").run(id);
  if (operation === "backup") {
    maintain();
    await createArchive(
      db,
      cfg.uploads,
      directory,
      cfg.origin,
      publicRoot,
      release,
    );
    db.prepare(
      "UPDATE site_transfers SET status='ready',active_slot=NULL,message='Cadangan siap diunduh. Berlaku 24 jam.' WHERE id=?",
    ).run(id);
    return;
  }
  await rm(stage, { recursive: true, force: true });
  const archive = await extractArchive(
    path.join(directory, "uploaded.zip"),
    stage,
    cfg.origin,
    publicRoot,
  );
  if (operation === "validate") {
    const summary = {
      createdAt: archive.manifest.createdAt,
      before: currentCounts(db),
      after: {
        works: archive.data.works.length,
        achievements: archive.data.achievements.length,
        media: archive.data.media.length,
      },
      assets: archive.manifest.counts.assets,
      bytes: archive.bytes,
    };
    db.prepare(
      "UPDATE site_transfers SET status='ready_review',active_slot=NULL,summary=?,expected_revision=?,message='ZIP valid. Periksa ringkasan sebelum memulihkan.' WHERE id=?",
    ).run(JSON.stringify(summary), contentRevision(db), id);
    return;
  }
  const expected = job().expected_revision;
  if (!expected || expected !== contentRevision(db))
    throw new CMSStateError(
      409,
      "Konten berubah. Tinjau ulang cadangan.",
      "VERSION_CONFLICT",
    );
  maintain();
  const safetyId = randomUUID();
  const safetyDir = path.join(cfg.dataDir, "transfers", safetyId);
  const row = job();
  db.prepare(
    "INSERT INTO site_transfers (id,admin_id,kind,status,message,created_at,expires_at) VALUES (?,?,?,?,?,?,?)",
  ).run(
    safetyId,
    row.admin_id,
    "backup",
    "running",
    "Cadangan pengaman sebelum pemulihan.",
    new Date().toISOString(),
    Date.now() + 24 * 60 * 60 * 1000,
  );
  db.prepare("UPDATE site_transfers SET safety_id=? WHERE id=?").run(
    safetyId,
    id,
  );
  try {
    await createArchive(
      db,
      cfg.uploads,
      safetyDir,
      cfg.origin,
      publicRoot,
      release,
    );
    db.prepare("UPDATE site_transfers SET status='ready' WHERE id=?").run(
      safetyId,
    );
    db.prepare("UPDATE site_transfers SET safety_id=? WHERE id=?").run(
      safetyId,
      id,
    );
  } catch (e) {
    db.prepare(
      "UPDATE site_transfers SET status='failed',message='Cadangan pengaman gagal. Pemulihan dibatalkan.' WHERE id=?",
    ).run(safetyId);
    db.prepare("UPDATE site_transfers SET safety_id=NULL WHERE id=?").run(id);
    throw e;
  }
  maintain();
  db.prepare(
    "UPDATE site_transfers SET message='Memulihkan konten dan media…' WHERE id=?",
  ).run(id);
  await applyArchive(
    db,
    cfg.uploads,
    archive.data,
    stage,
    expected,
    cfg.origin,
    () => {
      db.prepare(
        "UPDATE site_transfers SET status='completed',active_slot=NULL,message='Website berhasil dipulihkan. Muat ulang CMS.' WHERE id=?",
      ).run(id);
    },
  );
  await rm(stage, { recursive: true, force: true });
}
run()
  .catch((e) => {
    const conflict =
      e instanceof CMSStateError && e.code === "VERSION_CONFLICT";
    const message =
      (e instanceof Error && !("code" in e)) || e instanceof CMSStateError
        ? e.message
        : "Berkas tidak dapat diproses. Periksa ZIP dan ruang penyimpanan lalu coba kembali.";
    db.prepare(
      "UPDATE site_transfers SET status=?,active_slot=NULL,message=? WHERE id=? AND status!='completed'",
    ).run(conflict ? "needs_review" : "failed", message.slice(0, 400), id);
  })
  .finally(() => {
    db.prepare(
      "DELETE FROM app_meta WHERE key='cms_maintenance' AND value=?",
    ).run(id);
    db.close();
  });
