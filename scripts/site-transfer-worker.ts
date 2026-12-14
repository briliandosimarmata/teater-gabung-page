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
    uploads: string;
    dataDir: string;
    origin: string;
  };
  publicRoot: string;
};
const db = openDatabase();
const directory = path.join(cfg.dataDir, "transfers", id);
const stage = path.join(directory, "stage");
const job = async () => (await db.one<TransferRow>("SELECT * FROM site_transfers WHERE id=?", id))!;
const release = () =>
  db
    .run("DELETE FROM app_meta WHERE `key`='cms_maintenance' AND value=?", id);
const maintain = () => db.transaction(async tx => tx.run(
  "INSERT INTO app_meta (`key`,value) VALUES ('cms_maintenance',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", id,
), 'cms');
async function run() {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await db.run("UPDATE site_transfers SET status='running' WHERE id=?", id);
  if (operation === "backup") {
    await maintain();
    await createArchive(
      db,
      cfg.uploads,
      directory,
      cfg.origin,
      publicRoot,
      release,
    );
    await db.run("UPDATE site_transfers SET status='ready',active_slot=NULL,message='Cadangan siap diunduh. Berlaku 24 jam.' WHERE id=?", id);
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
      before: await currentCounts(db),
      after: {
        works: archive.data.works.length,
        achievements: archive.data.achievements.length,
        media: archive.data.media.length,
      },
      assets: archive.manifest.counts.assets,
      bytes: archive.bytes,
    };
    await db.run("UPDATE site_transfers SET status='ready_review',active_slot=NULL,summary=?,expected_revision=?,message='ZIP valid. Periksa ringkasan sebelum memulihkan.' WHERE id=?", JSON.stringify(summary), await contentRevision(db), id);
    return;
  }
  const expected = (await job()).expected_revision;
  if (!expected || expected !== await contentRevision(db))
    throw new CMSStateError(
      409,
      "Konten berubah. Tinjau ulang cadangan.",
      "VERSION_CONFLICT",
    );
  await maintain();
  const safetyId = randomUUID();
  const safetyDir = path.join(cfg.dataDir, "transfers", safetyId);
  const row = await job();
  await db.run("INSERT INTO site_transfers (id,admin_id,kind,status,message,created_at,expires_at) VALUES (?,?,?,?,?,?,?)",
    safetyId,
    row.admin_id,
    "backup",
    "running",
    "Cadangan pengaman sebelum pemulihan.",
    new Date().toISOString(),
    Date.now() + 24 * 60 * 60 * 1000,
  );
  await db.run("UPDATE site_transfers SET safety_id=? WHERE id=?",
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
    await db.run("UPDATE site_transfers SET status='ready' WHERE id=?",
      safetyId,
    );
    await db.run("UPDATE site_transfers SET safety_id=? WHERE id=?",
      safetyId,
      id,
    );
  } catch (e) {
    await db.run("UPDATE site_transfers SET status='failed',message='Cadangan pengaman gagal. Pemulihan dibatalkan.' WHERE id=?", safetyId);
    await db.run("UPDATE site_transfers SET safety_id=NULL WHERE id=?", id);
    throw e;
  }
  await maintain();
  await db.run("UPDATE site_transfers SET message='Memulihkan konten dan media…' WHERE id=?", id);
  await applyArchive(
    db,
    cfg.uploads,
    archive.data,
    stage,
    expected,
    cfg.origin,
    async tx => {
      await tx.run("UPDATE site_transfers SET status='completed',active_slot=NULL,message='Website berhasil dipulihkan. Muat ulang CMS.' WHERE id=?", id);
    },
  );
  await rm(stage, { recursive: true, force: true });
}
run()
  .catch(async (e) => {
    const conflict =
      e instanceof CMSStateError && e.code === "VERSION_CONFLICT";
    const message =
      (e instanceof Error && !("code" in e)) || e instanceof CMSStateError
        ? e.message
        : "Berkas tidak dapat diproses. Periksa ZIP dan ruang penyimpanan lalu coba kembali.";
    await db.run("UPDATE site_transfers SET status=?,active_slot=NULL,message=? WHERE id=? AND status!='completed'", conflict ? "needs_review" : "failed", message.slice(0, 400), id);
  })
  .finally(async () => {
    await db.run("DELETE FROM app_meta WHERE `key`='cms_maintenance' AND value=?", id);
    await db.close();
  });
