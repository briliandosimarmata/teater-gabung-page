import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
export async function runTransferQA({
  base,
  origin,
  data,
  cookie,
  generation,
  request,
}) {
  const post = (url, body, headers = {}) =>
    fetch(base + url, {
      method: "POST",
      headers: {
        cookie,
        Origin: origin,
        "X-CMS-Generation": generation,
        ...headers,
      },
      body,
    });
  async function wait(id) {
    for (let i = 0; i < 240; i++) {
      const response = await request("/api/admin/transfers/" + id);
      const job = await response.json();
      assert.equal(response.status, 200, JSON.stringify(job));
      if (!["queued", "running", "uploading"].includes(job.status)) return job;
      await new Promise((r) => setTimeout(r, 200));
    }
    throw Error("Transfer timeout");
  }
  let response = await fetch(base + "/api/admin/backups", {
    method: "POST",
    headers: { Origin: origin },
  });
  assert.equal(response.status, 401);
  response = await post("/api/admin/backups", undefined, {
    Origin: "https://evil.example",
  });
  assert.equal(response.status, 403);
  response = await post("/api/admin/backups", undefined, {
    "X-CMS-Generation": "stale",
  });
  assert.equal(response.status, 409);
  const png = readFileSync(
    "tests/fixtures/media/00000000-0000-4000-8000-000000000001.png",
  );
  const form = new FormData();
  form.set("file", new Blob([png]), "unused.png");
  const uploaded = await (
    await request("/api/admin/media", "POST", form)
  ).json();
  assert.ok(uploaded.id);
  const original = await (await request("/api/admin/export")).json();
  response = await post("/api/admin/backups");
  assert.equal(response.status, 202, await response.clone().text());
  const backup = await wait((await response.json()).id);
  assert.equal(backup.status, "ready", backup.message);
  const download = await request(backup.downloadUrl);
  assert.equal(download.status, 200);
  assert.match(download.headers.get("content-type"), /application\/zip/);
  assert.match(download.headers.get("content-disposition"), /attachment/);
  const bytes = Buffer.from(await download.arrayBuffer());
  assert.equal(bytes.readUInt32LE(), 0x04034b50);
  // Another genuine session cannot inspect or download the owner's private archives.
  const db = new Database(path.join(data, "teater.sqlite"));
  db.prepare("INSERT INTO app_meta VALUES ('cms_maintenance','qa')").run();
  assert.equal(
    (
      await request("/api/admin/settings", "PUT", {
        version: original.settings.version,
        data: original.settings.data,
      })
    ).status,
    423,
  );
  assert.equal(
    (await request("/api/admin/media/" + uploaded.id, "DELETE")).status,
    423,
  );
  db.prepare("DELETE FROM app_meta WHERE key='cms_maintenance'").run();
  const admin = db.prepare("SELECT * FROM admins LIMIT 1").get();
  const other = randomUUID();
  db.prepare("INSERT INTO admins VALUES (?,?,?,?)").run(
    other,
    "second-admin",
    admin.password_hash,
    new Date().toISOString(),
  );
  const { createHash, randomBytes } = await import("node:crypto");
  const token = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sessions VALUES (?,?,?,?)").run(
    createHash("sha256").update(token).digest("hex"),
    other,
    Date.now() + 600000,
    Date.now(),
  );
  const otherCookie = cookie.split("=")[0] + "=" + token;
  response = await request(
    "/api/admin/transfers/" + backup.id,
    "GET",
    undefined,
    { headers: { cookie: otherCookie } },
  );
  assert.equal(response.status, 404);
  response = await request(backup.downloadUrl, "GET", undefined, {
    headers: { cookie: otherCookie },
  });
  assert.equal(response.status, 404);
  response = await post("/api/admin/restores", Buffer.from("invalid"), {
    "Content-Type": "application/zip",
  });
  assert.equal(response.status, 202);
  assert.equal((await wait((await response.json()).id)).status, "failed");
  response = await post("/api/admin/restores", bytes, {
    "Content-Type": "application/zip",
  });
  assert.equal(response.status, 202, await response.clone().text());
  let restore = await wait((await response.json()).id);
  assert.equal(restore.status, "ready_review", restore.message);
  assert.equal(restore.summary.after.media, original.media.length);
  const settings = await (await request("/api/admin/settings")).json();
  await request("/api/admin/settings", "PUT", {
    version: settings.version,
    data: { ...settings.data, tagline: "Change after review" },
  });
  response = await post(
    "/api/admin/restores/" + restore.id + "/apply",
    JSON.stringify({
      expectedRevision: restore.expectedRevision,
      confirmation: "PULIHKAN",
    }),
    { "Content-Type": "application/json" },
  );
  assert.equal(response.status, 409);
  response = await post("/api/admin/restores/" + restore.id + "/review");
  assert.equal(response.status, 200);
  restore = await response.json();
  assert.notEqual(restore.expectedRevision, null);
  response = await post(
    "/api/admin/restores/" + restore.id + "/apply",
    JSON.stringify({
      expectedRevision: restore.expectedRevision,
      confirmation: "PULIHKAN",
    }),
    { "Content-Type": "application/json" },
  );
  assert.equal(response.status, 202, await response.clone().text());
  restore = await wait(restore.id);
  assert.equal(restore.status, "completed", restore.message);
  assert.ok(restore.safetyId);
  const safety = await request(
    "/api/admin/transfers/" + restore.safetyId + "/download",
  );
  assert.equal(safety.status, 200);
  await safety.arrayBuffer();
  assert.equal(
    (await (await request("/api/admin/settings")).json()).data.tagline,
    original.settings.data.tagline,
  );
  assert.deepEqual(
    Buffer.from(await (await request(uploaded.url)).arrayBuffer()),
    png,
  );
  assert.equal(
    (
      await request("/api/admin/settings", "PUT", {
        version: original.settings.version,
        data: original.settings.data,
      })
    ).status,
    409,
  );
  assert.equal((await request("/api/admin/me")).status, 200);
  db.prepare("UPDATE site_transfers SET expires_at=0 WHERE id=?").run(
    backup.id,
  );
  assert.equal((await request(backup.downloadUrl)).status, 410);
  db.close();
  console.log(
    "PASS: async ZIP backup/restore, safety backup, owner isolation, canonical origin, expiry, revision review, session preserved and stale-tab guard",
  );
  return (await (await request("/api/admin/me")).json()).generation;
}
