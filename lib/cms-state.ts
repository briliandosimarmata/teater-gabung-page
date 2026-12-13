import { createHash } from "node:crypto";
import type { Sqlite } from "./database.ts";
import { HttpError } from "./security.ts";
export class CMSStateError extends HttpError {
  constructor(
    status: number,
    message: string,
    public code: "CMS_BUSY" | "CMS_RELOAD_REQUIRED" | "VERSION_CONFLICT",
  ) {
    super(status, message);
  }
}
export function cmsGeneration(db: Sqlite) {
  return (
    db
      .prepare("SELECT value FROM app_meta WHERE key='cms_generation'")
      .get() as { value: string }
  ).value;
}
export function assertCMSWrite(db: Sqlite, generation: string | null) {
  if (generation !== cmsGeneration(db))
    throw new CMSStateError(
      409,
      "Website telah dipulihkan atau editor diperbarui. Salin isian lalu muat ulang CMS.",
      "CMS_RELOAD_REQUIRED",
    );
  if (
    db.prepare("SELECT value FROM app_meta WHERE key='cms_maintenance'").get()
  )
    throw new CMSStateError(
      423,
      "Cadangan atau pemulihan sedang diproses. Tunggu sebentar lalu coba lagi.",
      "CMS_BUSY",
    );
}
export function contentRevision(db: Sqlite) {
  return db
    .transaction(() =>
      createHash("sha256")
        .update(
          JSON.stringify({
            generation: cmsGeneration(db),
            settings: db.prepare("SELECT * FROM settings ORDER BY id").all(),
            entries: db.prepare("SELECT * FROM entries ORDER BY id").all(),
            media: db.prepare("SELECT * FROM media ORDER BY id").all(),
          }),
        )
        .digest("hex"),
    )
    .deferred();
}
