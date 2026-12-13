import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  rm,
  readFile,
  writeFile,
  readdir,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import yazl from "yazl";
import { openDatabase, migrate } from "../lib/database.ts";
import { repository } from "../lib/repository.ts";
import { uploadMedia } from "../lib/media.ts";
import {
  applyArchive,
  createArchive,
  extractArchive,
  diskSpace,
  hashFile,
} from "../lib/site-archive.ts";
import {
  cmsGeneration,
  contentRevision,
  assertCMSWrite,
} from "../lib/cms-state.ts";
const origin = "https://example.com";
const png = await readFile(
  "tests/fixtures/media/00000000-0000-4000-8000-000000000001.png",
);
test("website ZIP: byte-complete, drafts/unused, collision, rollback, revision and stale tabs", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "teater-archive-"));
  const db = openDatabase(path.join(dir, "teater.sqlite"));
  migrate(db);
  const repo = repository(db);
  repo.initialize();
  const uploads = path.join(dir, "uploads");
  try {
    db.prepare("INSERT INTO admins VALUES (?,?,?,?)").run(
      "private-admin",
      "private-login",
      "PRIVATE_PASSWORD_HASH",
      new Date().toISOString(),
    );
    db.prepare("INSERT INTO sessions VALUES (?,?,?,?)").run(
      "private-token",
      "private-admin",
      Date.now() + 100000,
      Date.now(),
    );
    const image = uploadMedia(db, uploads, png, "asli.png");
    uploadMedia(db, uploads, Buffer.from("%PDF-1.4\n%%EOF"), "unused.pdf");
    const settings = repo.getSettings();
    db.prepare("UPDATE settings SET data=? WHERE id=?").run(
      JSON.stringify({ ...settings.data, heroImage: origin + image.url }),
      "main",
    );
    const work = repo.listEntries("works")[0];
    const content = { ...work, status: "draft", cover: image.url };
    db.prepare("UPDATE entries SET data=?,status='draft' WHERE id=?").run(
      JSON.stringify(content),
      work.id,
    );
    const backupDir = path.join(dir, "zip");
    await createArchive(db, uploads, backupDir, origin);
    const stage = path.join(dir, "stage");
    const parsed = await extractArchive(
      path.join(backupDir, "website.zip"),
      stage,
      origin,
    );
    const files = await readdir(stage);
    assert.deepEqual(files.sort(), [
      "assets",
      "content.json",
      "manifest.json",
      "media",
    ]);
    assert.doesNotMatch(
      await readFile(path.join(stage, "content.json"), "utf8"),
      /PRIVATE_PASSWORD_HASH|private-token|private-login/,
    );
    assert.equal(parsed.data.media.length, 2);
    assert.equal(
      parsed.data.works.find((w) => w.id === work.id)!.status,
      "draft",
    );
    assert.equal(parsed.data.settings.data.heroImage, image.url);
    assert.deepEqual(await readFile(path.join(stage, "media", image.id)), png);
    const oldGeneration = cmsGeneration(db);
    await writeFile(
      path.join(uploads, image.id),
      Buffer.concat([png, Buffer.from("different bytes")]),
    );
    const beforeFiles = await readdir(uploads);
    const revision = contentRevision(db);
    await assert.rejects(
      applyArchive(db, uploads, parsed.data, stage, revision, origin, () => {
        throw new Error("fail before commit");
      }),
      /fail before commit/,
    );
    assert.equal(cmsGeneration(db), oldGeneration);
    assert.deepEqual(await readdir(uploads), beforeFiles);
    await assert.rejects(
      applyArchive(db, uploads, parsed.data, stage, "0".repeat(64), origin),
      /berubah/,
    );
    assert.deepEqual(await readdir(uploads), beforeFiles);
    await applyArchive(db, uploads, parsed.data, stage, revision, origin);
    assert.notEqual(cmsGeneration(db), oldGeneration);
    assert.throws(() => assertCMSWrite(db, oldGeneration), /dipulihkan/);
    assert.throws(() => assertCMSWrite(db, null));
    assertCMSWrite(db, cmsGeneration(db));
    assert.equal(
      (db.prepare("SELECT count(*) n FROM admins").get() as { n: number }).n,
      1,
    );
    assert.equal(
      (db.prepare("SELECT count(*) n FROM sessions").get() as { n: number }).n,
      1,
    );
    const restored = repo.listMedia().find((m) => m.name === "asli.png")!;
    assert.notEqual(restored.id, image.id);
    assert.equal(repo.getSettings().data.heroImage, restored.url);
    assert.deepEqual(await readFile(path.join(uploads, restored.id)), png);
    assert.equal(
      (await readFile(path.join(uploads, image.id))).length,
      png.length + 15,
    );
    db.prepare("INSERT INTO app_meta VALUES ('cms_maintenance','test')").run();
    assert.throws(() => assertCMSWrite(db, cmsGeneration(db)), /diproses/);
    db.prepare("DELETE FROM app_meta WHERE key='cms_maintenance'").run();
    await assert.rejects(diskSpace(dir, Number.MAX_SAFE_INTEGER), /Ruang/);
  } finally {
    db.close();
    await rm(dir, { recursive: true, force: true });
  }
});
async function zipFile(
  dest: string,
  files: { name: string; bytes: Buffer; mode?: number }[],
) {
  const zip = new yazl.ZipFile();
  const done = pipeline(zip.outputStream, createWriteStream(dest));
  for (const f of files)
    zip.addBuffer(f.bytes, f.name, { mode: f.mode ?? 0o100600 });
  zip.end();
  await done;
}
test("ZIP validation rejects unknown, duplicate, symlink, bombs, corrupt manifest and MIME", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "teater-invalid-"));
  try {
    const invalid = [
      { name: "unknown.txt", bytes: Buffer.from("x") },
      { name: "content.json", bytes: Buffer.from("{}"), mode: 0o120777 },
      { name: "content.json", bytes: Buffer.alloc(32 * 1024 ** 2 + 1) },
    ];
    for (let i = 0; i < invalid.length; i++) {
      const zip = path.join(dir, i + ".zip");
      await zipFile(zip, [invalid[i]]);
      await assert.rejects(
        extractArchive(zip, path.join(dir, "out" + i), origin),
      );
    }
    const duplicate = path.join(dir, "dup.zip");
    await zipFile(duplicate, [
      { name: "content.json", bytes: Buffer.from("{}") },
      { name: "content.json", bytes: Buffer.from("{}") },
    ]);
    await assert.rejects(
      extractArchive(duplicate, path.join(dir, "dup"), origin),
      /Path/,
    );
    const corrupt = path.join(dir, "bad.zip");
    await writeFile(corrupt, "bad zip");
    await assert.rejects(
      extractArchive(corrupt, path.join(dir, "bad"), origin),
    );
    const safe = path.join(dir, "path.zip");
    await zipFile(safe, [{ name: "safe00000000", bytes: Buffer.from("x") }]);
    for (const [i, name] of ["../evil.json", "/etc/passwdX"].entries()) {
      const raw = (await readFile(safe))
        .toString("latin1")
        .replaceAll("safe00000000", name);
      const target = path.join(dir, "path-" + i + ".zip");
      await writeFile(target, Buffer.from(raw, "latin1"));
      await assert.rejects(
        extractArchive(target, path.join(dir, "path-" + i), origin),
      );
    }
    // A valid archive with modified staged bytes cannot be extracted after manifest hashes are retained.
    const db = openDatabase(path.join(dir, "db.sqlite"));
    migrate(db);
    repository(db).initialize();
    await mkdir(path.join(dir, "uploads"));
    uploadMedia(db, path.join(dir, "uploads"), png, "valid.png");
    const arc = path.join(dir, "arc");
    await createArchive(db, path.join(dir, "uploads"), arc, origin);
    db.close();
    const staged = path.join(dir, "good");
    const parsed = await extractArchive(
      path.join(arc, "website.zip"),
      staged,
      origin,
    );
    assert.ok(parsed.manifest.counts.assets > 0);
    const entries: { name: string; bytes: Buffer }[] = [];
    async function walk(folder: string, prefix = "") {
      for (const e of await readdir(folder, { withFileTypes: true })) {
        const name = prefix + e.name;
        const full = path.join(folder, e.name);
        if (e.isDirectory()) await walk(full, name + "/");
        else entries.push({ name, bytes: await readFile(full) });
      }
    }
    await walk(staged);
    const originals = structuredClone(entries);
    entries.find((e) => e.name === "content.json")!.bytes = Buffer.from("{}");
    await zipFile(path.join(dir, "hash.zip"), entries);
    await assert.rejects(
      extractArchive(
        path.join(dir, "hash.zip"),
        path.join(dir, "hash"),
        origin,
      ),
      /Checksum/,
    );
    async function modified(
      name: string,
      change: (files: typeof entries, content: Record<string, unknown>) => void,
    ) {
      const files = structuredClone(originals).map((f) => ({
        ...f,
        bytes: Buffer.from(f.bytes),
      }));
      const contentFile = files.find((f) => f.name === "content.json")!;
      const content = JSON.parse(contentFile.bytes.toString());
      change(files, content);
      contentFile.bytes = Buffer.from(JSON.stringify(content));
      const manifestFile = files.find((f) => f.name === "manifest.json")!;
      const manifest = JSON.parse(manifestFile.bytes.toString());
      for (const f of files)
        if (f.name !== "manifest.json")
          manifest.files[f.name] = {
            size: f.bytes.length,
            sha256: createHash("sha256").update(f.bytes).digest("hex"),
          };
      manifestFile.bytes = Buffer.from(JSON.stringify(manifest));
      const dest = path.join(dir, name + ".zip");
      await zipFile(dest, files);
      return extractArchive(dest, path.join(dir, name), origin);
    }
    await assert.rejects(
      modified("mime", (files) => {
        files.find((f) => f.name.startsWith("media/"))!.bytes = Buffer.alloc(
          png.length,
          65,
        );
      }),
      /MIME/,
    );
    await assert.rejects(
      modified("missing-reference", (_files, content) => {
        (content.settings as { data: { heroImage: string } }).data.heroImage =
          "/media/aa.png";
      }),
      /dirujuk/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("ZIP streaming accepts multiple media totalling over 10 MiB", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "teater-large-"));
  const db = openDatabase(path.join(dir, "teater.sqlite"));
  try {
    migrate(db);
    repository(db).initialize();
    const uploads = path.join(dir, "uploads");
    for (let i = 0; i < 2; i++)
      uploadMedia(
        db,
        uploads,
        Buffer.concat([png, randomBytes(6 * 1024 ** 2)]),
        "large-" + i + ".png",
      );
    const zip = path.join(dir, "archive");
    await createArchive(db, uploads, zip, origin);
    assert.ok(
      (await hashFile(path.join(zip, "website.zip"))).size > 10 * 1024 ** 2,
    );
    const data = await extractArchive(
      path.join(zip, "website.zip"),
      path.join(dir, "stage"),
      origin,
    );
    assert.equal(data.data.media.length, 2);
  } finally {
    db.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('oversize logical content aborts backup before materializing export arrays',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'teater-json-limit-'));const db=openDatabase(path.join(dir,'teater.sqlite'));
 try{migrate(db);const repo=repository(db);repo.initialize();const example=repo.listEntries('works')[0];const insert=db.prepare('INSERT INTO entries VALUES (?,?,?,?,?,?,?,?)');
 db.transaction(()=>{for(let i=0;i<340;i++){const slug='large-'+i;insert.run(slug,'works',slug,JSON.stringify({...example,slug,body:'x'.repeat(100000)}),'draft',0,1,new Date().toISOString());}}).immediate();
 await mkdir(path.join(dir,'uploads'));await assert.rejects(createArchive(db,path.join(dir,'uploads'),path.join(dir,'archive'),origin),/32 MB/);assert.deepEqual(await readdir(path.join(dir,'archive')),[]);assert.equal(repo.listEntries('works').length,346);
 }finally{db.close();await rm(dir,{recursive:true,force:true});}
});
