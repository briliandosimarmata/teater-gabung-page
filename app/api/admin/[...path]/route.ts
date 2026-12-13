import { initializeTransfers } from "@/lib/site-transfers";
import { assertCMSWrite, CMSStateError, cmsGeneration } from "@/lib/cms-state";
import { config } from "@/lib/config";
import { uploadMedia, deleteMedia, validateReferences } from "@/lib/media";
import { ZodError } from "zod";
import { requireAdmin } from "@/lib/auth";
import {
  database,
  getSettings,
  listEntries,
  listMedia,
  exportContent,
} from "@/lib/store";
import {
  saveSettingsSchema,
  saveEntrySchema,
  workSchema,
  achievementSchema,
} from "@/lib/validation";
import {
  checkOrigin,
  HttpError,
  readJson,
  readBounded,
  MAX_UPLOAD_BYTES,
} from "@/lib/security";
import type { Collection } from "@/lib/types";
import { validationFeedback } from "@/lib/validation-errors";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path: string[] }> };
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
async function handle(request: Request, context: Context) {
  try {
    const user = await requireAdmin(request);
    if (request.method !== "GET") checkOrigin(request, config().origin);
    const { path } = await context.params;
    const [resource, id] = path;
    if (
      path.length > 2 ||
      (id && !["works", "achievements", "media"].includes(resource)) ||
      (id && ["GET", "POST"].includes(request.method)) ||
      (!id &&
        ["works", "achievements", "media"].includes(resource) &&
        ["PUT", "DELETE"].includes(request.method))
    )
      throw new HttpError(404, "Endpoint tidak ditemukan.");
    const db = database();
    await initializeTransfers();
    if (resource === "me" && request.method === "GET")
      return json({ ...user, generation: cmsGeneration(db) });
    if (request.method !== "GET")
      assertCMSWrite(db, request.headers.get("x-cms-generation"));
    if (resource === "settings") {
      if (request.method === "GET") return json(await getSettings());
      if (request.method === "PUT") {
        const body = saveSettingsSchema.parse(await readJson(request));
        const now = new Date().toISOString();
        const r = db
          .transaction(() => {
            assertCMSWrite(db, request.headers.get("x-cms-generation"));
            validateReferences(db, body.data);
            return db
              .prepare(
                "UPDATE settings SET data=?,version=version+1,updated_at=? WHERE id=? AND version=?",
              )
              .run(JSON.stringify(body.data), now, "main", body.version);
          })
          .immediate();
        if (!r.changes)
          return json(
            {
              error:
                "Konten telah diubah di sesi lain. Salin isian sebelum memuat ulang.",
              code: "VERSION_CONFLICT",
            },
            409,
          );
        return json(await getSettings());
      }
    }
    if (resource === "works" || resource === "achievements") {
      const collection: Collection = resource;
      if (request.method === "GET") return json(await listEntries(collection));
      if (request.method === "POST" || request.method === "PUT") {
        const body = saveEntrySchema.parse(await readJson(request));
        const data = (
          collection === "works" ? workSchema : achievementSchema
        ).parse(body.data);
        const now = new Date().toISOString();
        if (request.method === "POST") {
          const entryId = crypto.randomUUID();
          db.transaction(() => {
            assertCMSWrite(db, request.headers.get("x-cms-generation"));
            validateReferences(db, data);
            db.prepare(
              "INSERT INTO entries (id,collection,slug,data,status,sort_order,version,updated_at) VALUES (?,?,?,?,?,?,?,?)",
            ).run(
              entryId,
              collection,
              "slug" in data ? data.slug : null,
              JSON.stringify(data),
              data.status,
              data.sortOrder,
              1,
              now,
            );
          }).immediate();
          return json(
            { ...data, id: entryId, version: 1, updatedAt: now },
            201,
          );
        }
        if (!id || !body.version)
          throw new HttpError(400, "ID dan versi diperlukan.");
        const r = db
          .transaction(() => {
            assertCMSWrite(db, request.headers.get("x-cms-generation"));
            validateReferences(db, data);
            return db
              .prepare(
                "UPDATE entries SET slug=?,data=?,status=?,sort_order=?,version=version+1,updated_at=? WHERE id=? AND collection=? AND version=?",
              )
              .run(
                "slug" in data ? data.slug : null,
                JSON.stringify(data),
                data.status,
                data.sortOrder,
                now,
                id,
                collection,
                body.version,
              );
          })
          .immediate();
        if (!r.changes)
          return json(
            {
              error:
                "Konten berubah atau telah dihapus. Salin isian sebelum memuat ulang.",
              code: "VERSION_CONFLICT",
            },
            409,
          );
        return json({ ...data, id, version: body.version + 1, updatedAt: now });
      }
      if (request.method === "DELETE" && id) {
        const v = Number(new URL(request.url).searchParams.get("version"));
        if (!Number.isInteger(v) || v < 1)
          throw new HttpError(400, "Versi diperlukan.");
        const r = db
          .transaction(() => {
            assertCMSWrite(db, request.headers.get("x-cms-generation"));
            return db
              .prepare(
                "DELETE FROM entries WHERE id=? AND collection=? AND version=?",
              )
              .run(id, collection, v);
          })
          .immediate();
        if (!r.changes)
          return json(
            {
              error: "Konten berubah atau telah dihapus. Muat ulang daftar.",
              code: "VERSION_CONFLICT",
            },
            409,
          );
        return json({ ok: true });
      }
    }
    if (resource === "media") {
      if (request.method === "GET") return json(await listMedia());
      if (request.method === "POST") {
        if (
          !request.headers
            .get("content-type")
            ?.startsWith("multipart/form-data")
        )
          throw new HttpError(
            415,
            "Unggahan harus menggunakan multipart/form-data.",
          );
        const bytes = await readBounded(request, MAX_UPLOAD_BYTES + 128 * 1024);
        let form: FormData;
        try {
          form = await new Response(bytes, {
            headers: {
              "Content-Type": request.headers.get("content-type") || "",
            },
          }).formData();
        } catch {
          throw new HttpError(400, "Multipart tidak valid.");
        }
        if (form.getAll("file").length !== 1)
          throw new HttpError(400, "Pilih satu file.");
        const file = form.get("file");
        if (!file || typeof file === "string" || !("arrayBuffer" in file))
          throw new HttpError(400, "Pilih satu file.");
        if (file.size > MAX_UPLOAD_BYTES)
          throw new HttpError(413, "Ukuran file maksimal 10 MB.");
        const body = new Uint8Array(await file.arrayBuffer());
        assertCMSWrite(db, request.headers.get("x-cms-generation"));
        return json(
          uploadMedia(db, config().uploads, body, file.name, () =>
            assertCMSWrite(db, request.headers.get("x-cms-generation")),
          ),
          201,
        );
      }
      if (request.method === "DELETE" && id) {
        deleteMedia(db, config().uploads, id, () =>
          assertCMSWrite(db, request.headers.get("x-cms-generation")),
        );
        return json({ ok: true });
      }
    }
    if (resource === "export" && request.method === "GET")
      return json(exportContent());
    throw new HttpError(404, "Endpoint tidak ditemukan.");
  } catch (error) {
    if (error instanceof ZodError) return json(validationFeedback(error), 400);
    if (error instanceof HttpError)
      return json(
        {
          error: error.message,
          ...(error instanceof CMSStateError ? { code: error.code } : {}),
        },
        error.status,
      );
    if (
      error instanceof Error &&
      /UNIQUE constraint failed/.test(error.message)
    )
      return json(
        {
          error: "Slug sudah dipakai. Pilih slug lain.",
          code: "SLUG_CONFLICT",
          fieldErrors: { slug: ["Slug sudah dipakai. Pilih slug lain."] },
        },
        409,
      );
    console.error("CMS request failed", error);
    return json({ error: "Permintaan gagal diproses. Coba lagi." }, 500);
  }
}
export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
