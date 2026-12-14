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
import { database } from "../lib/database.ts";
import { testDatabase } from "./mysql-fixture.ts";
import { repository, seed } from "../lib/repository.ts";
import { uploadMedia } from "../lib/media.ts";
import { createArchive } from "../lib/site-archive.ts";
import {
  newTransfer,
  startTransfer,
  transferDir,
  type TransferRow,
} from "../lib/site-transfers.ts";
import { contentRevision, cmsGeneration } from "../lib/cms-state.ts";
test("worker isolation, safety-backup failure, interruption and restart recovery", async t => {
  const fixture = await testDatabase();
  t.after(fixture.close);
  Object.assign(process.env, fixture.env);
  const dir = await mkdtemp(path.join(tmpdir(), "teater-worker-"));
  process.env.DATA_DIR = dir;
  process.env.SITE_URL = "https://example.com";
  process.env.TRUST_PROXY = "none";
  const db = database();
  t.after(() => db.close());
  await seed(db);
  const admin = randomUUID();
  await db.run("INSERT INTO admins VALUES (?,?,?,?)", admin,
    "test-worker",
    "not-a-real-password-hash",
    new Date().toISOString(),
  );
  const job = async (id: string) => (await db.one<TransferRow>("SELECT * FROM site_transfers WHERE id=?", id))!;
  const wait = async (id: string) => {
    for (let i = 0; i < 200; i++) {
      const row = await job(id);
      if (row.active_slot === null) return row;
      await new Promise((r) => setTimeout(r, 30));
    }
    throw Error("worker timed out");
  };
  try {
    const uploads = path.join(dir, "uploads");
    const media = await uploadMedia(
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
    const id = await newTransfer(db, admin, "restore");
    await mkdir(transferDir(id));
    await copyFile(
      path.join(archive, "website.zip"),
      path.join(transferDir(id), "uploaded.zip"),
    );
    await db.run("UPDATE site_transfers SET expected_revision=? WHERE id=?", await contentRevision(db),
      id,
    );
    const generation = await cmsGeneration(db);
    await unlink(path.join(uploads, media.id));
    startTransfer(id, "apply");
    const failed = await wait(id);
    assert.equal(failed.status, "failed");
    assert.equal(await cmsGeneration(db), generation);
    assert.equal((await repository(db).listMedia()).length, 1);
    assert.equal(
      (
        await db.one("SELECT count(*) n FROM site_transfers WHERE kind='backup' AND status='failed'") as { n: number }
      ).n,
      1,
    );
    for (
      let i = 0;
      i < 100 &&
      await db.one("SELECT value FROM app_meta WHERE `key`='cms_maintenance'");
      i++
    )
      await new Promise((r) => setTimeout(r, 10));
    assert.equal(
      await db.one("SELECT value FROM app_meta WHERE `key`='cms_maintenance'"),
      undefined,
    );
    const interrupted = await newTransfer(db, admin, "backup");
    startTransfer(interrupted, "backup");
    const runtime = (
      globalThis as typeof globalThis & {
        teaterTransfers: { workers: Map<string, Worker> };
      }
    ).teaterTransfers;
    await runtime.workers.get(interrupted)!.terminate();
    assert.equal((await wait(interrupted)).status, "failed");
    const unfinished = await newTransfer(db, admin, "backup");
    await db.run("INSERT INTO app_meta VALUES ('cms_maintenance',?)", unfinished,
    );
    const recovery = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "--input-type=module",
        "-e",
        "import {initializeTransfers} from './lib/site-transfers.ts';import {database} from './lib/database.ts';await initializeTransfers();await database().close();",
      ],
      { env: process.env, encoding: "utf8" },
    );
    assert.equal(recovery.status, 0, recovery.stderr);
    assert.equal((await job(unfinished)).status, "failed");
    assert.equal(
      await db.one("SELECT value FROM app_meta WHERE `key`='cms_maintenance'"),
      undefined,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
