// Private website archives: logical content and whitelisted assets only. Never zip the DB.
import { createReadStream, createWriteStream, constants } from "node:fs";
import {
  mkdir,
  readFile,
  writeFile,
  readdir,
  lstat,
  rm,
  copyFile,
  statfs,
  open,
  chmod,
} from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { Transform, Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { z } from "zod";
import yazl from "yazl";
import yauzl from "yauzl";
import { copySnapshotMedia } from "./backup.ts";
import { CommitOutcomeUnknown, type Database, type DbConnection } from "./database.ts";
import { repository } from "./repository.ts";
import { exportSchema } from "./importer.ts";
import { mediaReferences, MEDIA_KEY, mediaPath } from "./media.ts";
import { detectFileType, MAX_UPLOAD_BYTES } from "./security.ts";
import { contentRevision, CMSStateError } from "./cms-state.ts";
export const ARCHIVE_LIMITS = {
  zip: 1024 ** 3,
  expanded: 2 * 1024 ** 3,
  json: 32 * 1024 ** 2,
  files: 10000,
  reserve: 512 * 1024 ** 2,
};
const fileSchema = z
  .object({
    size: z.number().int().nonnegative(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
const manifestSchema = z
  .object({
    formatVersion: z.literal(1),
    application: z.literal("teater-gabung"),
    compatibility: z.literal("cms-v1"),
    createdAt: z.string().datetime({ offset: true }),
    origin: z.string().url(),
    counts: z
      .object({
        works: z.number().int().nonnegative(),
        achievements: z.number().int().nonnegative(),
        media: z.number().int().nonnegative(),
        assets: z.number().int().nonnegative(),
      })
      .strict(),
    files: z.record(z.string(), fileSchema),
  })
  .strict();
export type ArchiveContent = z.infer<typeof exportSchema>;
export type ArchiveSummary = {
  createdAt: string;
  before: { works: number; achievements: number; media: number };
  after: { works: number; achievements: number; media: number };
  assets: number;
  bytes: number;
};
export async function diskSpace(directory: string, needed: number) {
  const s = await statfs(directory);
  if (s.bavail * s.bsize < needed + ARCHIVE_LIMITS.reserve)
    throw new Error(
      "Ruang penyimpanan tidak cukup. Sisakan setidaknya 512 MB setelah operasi.",
    );
}
export async function hashFile(file: string) {
  const hash = createHash("sha256");
  let size = 0;
  for await (const b of createReadStream(file)) {
    hash.update(b);
    size += b.length;
  }
  return { size, sha256: hash.digest("hex") };
}
export async function builtinAssets(root = path.resolve("public")) {
  const files = new Map<string, string>();
  async function visit(dir: string) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const file = path.join(dir, e.name);
      if (e.isSymbolicLink())
        throw new Error("Aset bawaan tidak boleh symlink.");
      if (e.isDirectory()) await visit(file);
      else if (e.isFile()) {
        const relative = path.relative(root, file).split(path.sep).join("/");
        if (!/\.(png|jpg|jpeg|webp|svg|gif|avif)$/i.test(relative)) continue;
        files.set("assets/" + relative, file);
      }
    }
  }
  await visit(path.join(root, "images"));
  return files;
}
function canonicalMedia(
  value: unknown,
  origins: string[],
  mapping = new Map<string, string>(),
): unknown {
  if (Array.isArray(value))
    return value.map((v) => canonicalMedia(v, origins, mapping));
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, val]) => {
      const normalize = (url: string) => {
        for (const origin of origins)
          if (
            url.startsWith(origin + "/media/") ||
            url.startsWith(origin + "/images/")
          )
            url = url.slice(origin.length);
        if (url.startsWith("/media/"))
          return "/media/" + (mapping.get(url.slice(7)) ?? url.slice(7));
        return url;
      };
      return [
        key,
        ["heroImage", "cover", "attachment", "image", "url"].includes(key) &&
        typeof val === "string"
          ? normalize(val)
          : key === "images" && Array.isArray(val)
            ? val.map((v) => (typeof v === "string" ? normalize(v) : v))
            : canonicalMedia(val, origins, mapping),
      ];
    }),
  );
}
function localAssets(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(localAssets);
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([k, v]) =>
    ["heroImage", "cover", "attachment", "image"].includes(k) &&
    typeof v === "string" &&
    v.startsWith("/images/")
      ? [v]
      : k === "images" && Array.isArray(v)
        ? v.filter(
            (s): s is string =>
              typeof s === "string" && s.startsWith("/images/"),
          )
        : localAssets(v),
  );
}
function validateContent(
  data: ArchiveContent,
  files: Set<string>,
  assets: Map<string, string>,
) {
  const ids = new Set<string>(),
    slugs = new Set<string>(),
    media = new Set<string>();
  for (const row of [...data.works, ...data.achievements]) {
    if (ids.has(row.id)) throw new Error("ID konten duplikat.");
    ids.add(row.id);
    if ("slug" in row) {
      if (slugs.has(row.slug)) throw new Error("Slug duplikat.");
      slugs.add(row.slug);
    }
  }
  for (const m of data.media) {
    if (
      media.has(m.id) ||
      m.url !== "/media/" + m.id ||
      !files.has("media/" + m.id)
    )
      throw new Error("Metadata atau file media tidak lengkap.");
    media.add(m.id);
  }
  for (const id of mediaReferences(data))
    if (!media.has(id)) throw new Error("Media yang dirujuk tidak ada: " + id);
  for (const url of localAssets(data))
    if (!assets.has("assets" + url))
      throw new Error("Aset lokal tidak tersedia: " + url);
}
export async function currentCounts(db: DbConnection) {
  const n = async (sql: string) => (await db.one<{n:number}>(sql))!.n;
  return {
    works: await n("SELECT count(*) n FROM entries WHERE collection='works'"),
    achievements: await n("SELECT count(*) n FROM entries WHERE collection='achievements'"),
    media: await n("SELECT count(*) n FROM media"),
  };
}
export async function createArchive(
  db: Database,
  uploads: string,
  directory: string,
  origin: string,
  publicRoot = path.resolve("public"),
  snapshotReady?: () => Promise<unknown>,
) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await diskSpace(directory, ARCHIVE_LIMITS.reserve);
  const snapshot = path.join(directory, "snapshot-" + randomUUID());
  try {
    const data = await db.transaction(async tx => {
      // Bound the source before materializing repository arrays or JSON strings.
      const stored = await tx.one<{n:string}>("SELECT COALESCE(SUM(OCTET_LENGTH(data)),0) n FROM (SELECT data FROM entries UNION ALL SELECT data FROM settings) AS content_rows");
      if (Number(stored?.n) > ARCHIVE_LIMITS.json) throw new Error("Konten JSON melampaui batas 32 MB.");
      const count = await tx.one<{n:number}>("SELECT count(*) n FROM media");
      if (Number(count?.n) + 2 > ARCHIVE_LIMITS.files) throw new Error("Jumlah file melampaui batas.");
      const exported = exportSchema.parse(canonicalMedia(await repository(tx).exportContent(), [origin]));
      const mediaBytes = exported.media.reduce((total, item) => total + item.size, 0);
      if (mediaBytes > ARCHIVE_LIMITS.expanded) throw new Error("Isi cadangan melampaui 2 GB.");
      await diskSpace(directory, mediaBytes);
      await copySnapshotMedia(uploads, snapshot, exported.media);
      return exported;
    }, 'cms');
    await snapshotReady?.();
    const assets = await builtinAssets(publicRoot);
    const files: Record<string, { size: number; sha256: string }> = {};
    const sources = new Map<string, string>(assets);
    const json = Buffer.from(JSON.stringify(data));
    if (json.length > ARCHIVE_LIMITS.json)
      throw new Error("Konten JSON melampaui batas 32 MB.");
    const contentFile = path.join(snapshot, "content.json");
    await writeFile(contentFile, json, { mode: 0o600 });
    sources.set("content.json", contentFile);
    for (const m of data.media)
      sources.set(
        "media/" + m.id,
        mediaPath(path.join(snapshot, "uploads"), m.id),
      );
    if (sources.size + 1 > ARCHIVE_LIMITS.files)
      throw new Error("Jumlah file melampaui batas.");
    let expanded = 0;
    for (const [key, file] of sources) {
      files[key] = await hashFile(file);
      expanded += files[key].size;
      if (expanded > ARCHIVE_LIMITS.expanded)
        throw new Error("Isi cadangan melampaui 2 GB.");
    }
    validateContent(data, new Set(sources.keys()), assets);
    for (const m of data.media)
      if (files["media/" + m.id].size !== m.size)
        throw new Error("Ukuran media tidak sesuai.");
    await diskSpace(directory, expanded + ARCHIVE_LIMITS.json);
    const manifest = manifestSchema.parse({
      formatVersion: 1,
      application: "teater-gabung",
      compatibility: "cms-v1",
      createdAt: data.exportedAt,
      origin,
      counts: {
        works: data.works.length,
        achievements: data.achievements.length,
        media: data.media.length,
        assets: assets.size,
      },
      files,
    });
    const zip = new yazl.ZipFile();
    const target = path.join(directory, "website.zip");
    let bytes = 0;
    const cap = new Transform({
      transform(chunk, _encoding, cb) {
        bytes += chunk.length;
        cb(
          bytes > ARCHIVE_LIMITS.zip ? new Error("ZIP melampaui 1 GB.") : null,
          chunk,
        );
      },
    });
    const output = createWriteStream(target, { flags: "wx", mode: 0o600 });
    const done = pipeline(zip.outputStream, cap, output);
    zip.on("error", (e) => (zip.outputStream as Readable).destroy(e));
    for (const [key, file] of sources)
      zip.addFile(file, key, { mode: 0o100600 });
    zip.addBuffer(Buffer.from(JSON.stringify(manifest)), "manifest.json", {
      mode: 0o100600,
    });
    zip.end();
    await done;
    const zipFile = await open(target, "r");
    try {
      await zipFile.sync();
    } finally {
      await zipFile.close();
    }
    const zipDir = await open(directory, "r");
    try {
      await zipDir.sync();
    } finally {
      await zipDir.close();
    }
    return { manifest, bytes };
  } finally {
    await rm(snapshot, { recursive: true, force: true });
  }
}
export async function extractArchive(
  source: string,
  stage: string,
  origin: string,
  publicRoot = path.resolve("public"),
) {
  if ((await lstat(source)).size > ARCHIVE_LIMITS.zip)
    throw new Error("ZIP maksimal 1 GB.");
  await mkdir(stage, { recursive: true, mode: 0o700 });
  const assets = await builtinAssets(publicRoot);
  const extracted = new Map<string, { size: number; sha256: string }>();
  let total = 0;
  const zip = await new Promise<yauzl.ZipFile>((resolve, reject) =>
    yauzl.open(
      source,
      { lazyEntries: true, strictFileNames: true, validateEntrySizes: true },
      (err, z) => (err ? reject(err) : resolve(z!)),
    ),
  );
  try {
    await new Promise<void>((resolve, reject) => {
      let stopped = false;
      const fail = (e: unknown) => {
        if (stopped) return;
        stopped = true;
        zip.close();
        reject(e);
      };
      zip.on("error", fail);
      zip.on("end", () => {
        if (!stopped) resolve();
      });
      zip.on("entry", (entry: yauzl.Entry) => {
        void (async () => {
          const key = entry.fileName;
          const mode = entry.externalFileAttributes >>> 16;
          const type = mode & 0o170000;
          if (
            extracted.size >= ARCHIVE_LIMITS.files ||
            entry.isEncrypted() ||
            (type !== 0 && type !== 0o100000) ||
            key.includes("\\") ||
            key.split("/").some((s) => !s || s === "." || s === "..") ||
            path.posix.isAbsolute(key) ||
            extracted.has(key)
          )
            throw new Error("Path, jenis, atau jumlah file ZIP tidak valid.");
          const allowed =
            key === "content.json" ||
            key === "manifest.json" ||
            (key.startsWith("media/") && MEDIA_KEY.test(key.slice(6))) ||
            assets.has(key);
          if (!allowed) throw new Error("File ZIP tidak dikenal: " + key);
          const limit =
            key === "content.json" || key === "manifest.json"
              ? ARCHIVE_LIMITS.json
              : key.startsWith("media/")
                ? MAX_UPLOAD_BYTES
                : 50 * 1024 ** 2;
          if (
            entry.uncompressedSize > limit ||
            total + entry.uncompressedSize > ARCHIVE_LIMITS.expanded
          )
            throw new Error("Ukuran isi ZIP melampaui batas.");
          await diskSpace(stage, entry.uncompressedSize);
          const stream = await new Promise<NodeJS.ReadableStream>((res, rej) =>
            zip.openReadStream(entry, (e, s) => (e ? rej(e) : res(s!))),
          );
          const dest = path.join(stage, key);
          await mkdir(path.dirname(dest), { recursive: true, mode: 0o700 });
          let size = 0;
          const hash = createHash("sha256");
          const bound = new Transform({
            transform(chunk, _encoding, cb) {
              size += chunk.length;
              total += chunk.length;
              if (size > limit || total > ARCHIVE_LIMITS.expanded) {
                cb(new Error("Ekspansi ZIP melampaui batas."));
                return;
              }
              hash.update(chunk);
              cb(null, chunk);
            },
          });
          await pipeline(
            stream,
            bound,
            createWriteStream(dest, { flags: "wx", mode: 0o600 }),
          );
          if (size !== entry.uncompressedSize)
            throw new Error("Ukuran ZIP tidak cocok.");
          extracted.set(key, { size, sha256: hash.digest("hex") });
          zip.readEntry();
        })().catch(fail);
      });
      zip.readEntry();
    });
    const manifest = manifestSchema.parse(
      JSON.parse(await readFile(path.join(stage, "manifest.json"), "utf8")),
    );
    if (Object.keys(manifest.files).length + 1 !== extracted.size)
      throw new Error("Daftar file manifest tidak cocok.");
    for (const [key, expected] of Object.entries(manifest.files)) {
      const actual = extracted.get(key);
      if (
        !actual ||
        actual.size !== expected.size ||
        actual.sha256 !== expected.sha256
      )
        throw new Error("Checksum tidak cocok: " + key);
    }
    const suppliedAssets = [...extracted.keys()].filter((k) =>
      k.startsWith("assets/"),
    );
    if (suppliedAssets.length !== assets.size)
      throw new Error("Aset bawaan tidak kompatibel.");
    for (const [key, file] of assets) {
      const current = await hashFile(file);
      if (current.sha256 !== extracted.get(key)?.sha256)
        throw new Error("Versi aset tidak kompatibel: " + key);
    }
    const data = exportSchema.parse(
      canonicalMedia(
        JSON.parse(await readFile(path.join(stage, "content.json"), "utf8")),
        [manifest.origin, origin],
      ),
    );
    validateContent(data, new Set(extracted.keys()), assets);
    if (
      [...extracted.keys()].filter((k) => k.startsWith("media/")).length !==
      data.media.length
    )
      throw new Error("Media ZIP tidak cocok dengan konten.");
    for (const m of data.media) {
      const file = path.join(stage, "media", m.id);
      const handle = await open(file, "r");
      const bytes = Buffer.alloc(12);
      try {
        await handle.read(bytes, 0, 12, 0);
      } finally {
        await handle.close();
      }
      const type = detectFileType(bytes);
      if (
        type?.mime !== m.mime ||
        !m.id.endsWith("." + type.extension) ||
        extracted.get("media/" + m.id)?.size !== m.size
      )
        throw new Error("MIME atau ukuran media tidak cocok.");
    }
    if (
      manifest.counts.works !== data.works.length ||
      manifest.counts.achievements !== data.achievements.length ||
      manifest.counts.media !== data.media.length ||
      manifest.counts.assets !== assets.size
    )
      throw new Error("Jumlah isi manifest tidak cocok.");
    return { data, manifest, bytes: total };
  } catch (e) {
    await rm(stage, { recursive: true, force: true });
    throw e;
  } finally {
    zip.close();
  }
}
export async function applyArchive(
  db: Database,
  uploads: string,
  data: ArchiveContent,
  stage: string,
  expectedRevision: string,
  origin: string,
  commitHook?: (tx: DbConnection) => Promise<void>,
) {
  const installed: string[] = [];
  const mapping = new Map<string, string>();
  await mkdir(uploads, { recursive: true, mode: 0o700 });
  try {
    for (const m of data.media) {
      let id = m.id;
      const source = path.join(stage, "media", m.id);
      try {
        const old = await lstat(mediaPath(uploads, id));
        if (!old.isFile()) throw new Error("Tujuan media bukan file reguler.");
        if (
          (await hashFile(mediaPath(uploads, id))).sha256 !==
          (await hashFile(source)).sha256
        )
          id = randomUUID() + path.extname(m.id);
        else continue;
      } catch (e) {
        if (!(e && typeof e === "object" && "code" in e && e.code === "ENOENT"))
          throw e;
      }
      if (id !== m.id) mapping.set(m.id, id);
      const target = mediaPath(uploads, id);
      await copyFile(source, target, constants.COPYFILE_EXCL);
      installed.push(target);
      await chmod(target, 0o600);
      const f = await open(target, "r");
      try {
        await f.sync();
      } finally {
        await f.close();
      }
    }
    const dir = await open(uploads, "r");
    try {
      await dir.sync();
    } finally {
      await dir.close();
    }
    const rewritten = exportSchema.parse(
      canonicalMedia(data, [origin], mapping),
    );
    for (const m of rewritten.media) m.id = mapping.get(m.id) ?? m.id;
    await db.transaction(async tx => {
      if (await contentRevision(tx) !== expectedRevision)
        throw new CMSStateError(
          409,
          "Konten berubah setelah peninjauan. Tinjau ulang cadangan.",
          "VERSION_CONFLICT",
        );
      await tx.run("DELETE FROM entries");
      await tx.run("DELETE FROM media");
      await tx.run("DELETE FROM settings");
      await tx.run("INSERT INTO settings VALUES (?,?,?,?)",
        "main",
        JSON.stringify(rewritten.settings.data),
        rewritten.settings.version,
        rewritten.settings.updatedAt,
      );
      for (const [collection, rows] of [
        ["works", rewritten.works],
        ["achievements", rewritten.achievements],
      ] as const)
        for (const row of rows) {
          const { id, version, updatedAt, ...content } = row;
          await tx.run("INSERT INTO entries VALUES (?,?,?,?,?,?,?,?)",
            id,
            collection,
            "slug" in row ? row.slug : null,
            JSON.stringify(content),
            row.status,
            row.sortOrder,
            version,
            updatedAt,
          );
        }
      for (const m of rewritten.media)
        await tx.run("INSERT INTO media VALUES (?,?,?,?,?)",
          m.id,
          m.name,
          m.mime,
          m.size,
          m.createdAt,
        );
      await tx.run("UPDATE app_meta SET value=? WHERE `key`='cms_generation'",
        randomUUID().replaceAll("-", ""),
      );
      await tx.run("INSERT INTO app_meta VALUES ('seed_completed',?) ON DUPLICATE KEY UPDATE value=app_meta.value", new Date().toISOString());
      await commitHook?.(tx);
    }, 'cms');
    // Old media are retained, never remove files after a successful content replacement.
  } catch (e) {
    if (!(e instanceof CommitOutcomeUnknown))
      for (const file of installed) await rm(file, { force: true });
    throw e;
  }
}
