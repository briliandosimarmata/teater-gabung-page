import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  rm,
  mkdir,
  copyFile,
  readFile,
  unlink,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { Worker } from "node:worker_threads";
import { database, migrate } from "../lib/database.ts";
import { repository } from "../lib/repository.ts";
import { uploadMedia } from "../lib/media.ts";
import { createArchive } from "../lib/site-archive.ts";
import {
  newTransfer,
  startTransfer,
  transferDir,
  type TransferRow,
} from "../lib/site-transfers.ts";
import { contentRevision, cmsGeneration } from "../lib/cms-state.ts";
test("worker isolation, safety-backup failure, interruption and restart recovery", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "teater-worker-"));
  process.env.DATA_DIR = dir;
  process.env.SITE_URL = "https://example.com";
  process.env.TRUST_PROXY = "none";
  const db = database();
  migrate(db);
  repository(db).initialize();
  const admin = randomUUID();
  db.prepare("INSERT INTO admins VALUES (?,?,?,?)").run(
    admin,
    "test-worker",
    "not-a-real-password-hash",
    new Date().toISOString(),
  );
  const job = (id: string) =>
    db
      .prepare("SELECT * FROM site_transfers WHERE id=?")
      .get(id) as TransferRow;
  const wait = async (id: string) => {
    for (let i = 0; i < 200; i++) {
      const row = job(id);
      if (row.active_slot === null) return row;
      await new Promise((r) => setTimeout(r, 30));
    }
    throw Error("worker timed out");
  };
  try {
    const uploads = path.join(dir, "uploads");
    const media = uploadMedia(
      db,
      uploads,
      await readFile(
        "tests/fixtures/media/00000000-0000-4000-8000-000000000001.png",
      ),
      "original.png",
    );
    const archive = path.join(dir, "source");
    await createArchive(db, uploads, archive, process.env.SITE_URL);
    await mkdir(path.join(dir, "transfers"));
    const id = newTransfer(db, admin, "restore");
    await mkdir(transferDir(id));
    await copyFile(
      path.join(archive, "website.zip"),
      path.join(transferDir(id), "uploaded.zip"),
    );
    db.prepare("UPDATE site_transfers SET expected_revision=? WHERE id=?").run(
      contentRevision(db),
      id,
    );
    const generation = cmsGeneration(db);
    await unlink(path.join(uploads, media.id));
    startTransfer(id, "apply");
    const failed = await wait(id);
    assert.equal(failed.status, "failed");
    assert.equal(cmsGeneration(db), generation);
    assert.equal(repository(db).listMedia().length, 1);
    assert.equal(
      (
        db
          .prepare(
            "SELECT count(*) n FROM site_transfers WHERE kind='backup' AND status='failed'",
          )
          .get() as { n: number }
      ).n,
      1,
    );
    for (
      let i = 0;
      i < 100 &&
      db
        .prepare("SELECT value FROM app_meta WHERE key='cms_maintenance'")
        .get();
      i++
    )
      await new Promise((r) => setTimeout(r, 10));
    assert.equal(
      db
        .prepare("SELECT value FROM app_meta WHERE key='cms_maintenance'")
        .get(),
      undefined,
    );
    const interrupted = newTransfer(db, admin, "backup");
    startTransfer(interrupted, "backup");
    const runtime = (
      globalThis as typeof globalThis & {
        teaterTransfers: { workers: Map<string, Worker> };
      }
    ).teaterTransfers;
    await runtime.workers.get(interrupted)!.terminate();
    assert.equal((await wait(interrupted)).status, "failed");
    const unfinished = newTransfer(db, admin, "backup");
    db.prepare("INSERT INTO app_meta VALUES ('cms_maintenance',?)").run(
      unfinished,
    );
    const recovery = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "--input-type=module",
        "-e",
        "import {initializeTransfers} from './lib/site-transfers.ts';await initializeTransfers();",
      ],
      { env: process.env, encoding: "utf8" },
    );
    assert.equal(recovery.status, 0, recovery.stderr);
    assert.equal(job(unfinished).status, "failed");
    assert.equal(
      db
        .prepare("SELECT value FROM app_meta WHERE key='cms_maintenance'")
        .get(),
      undefined,
    );
  } finally {
    db.close();
    await rm(dir, { recursive: true, force: true });
  }
});
