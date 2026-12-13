import { ZodError, z } from "zod";
import { requireAdmin } from "./auth";
import { config } from "./config";
import { database } from "./database";
import { checkOrigin, HttpError, readJson } from "./security";
import { CMSStateError } from "./cms-state";
import {
  initializeTransfers,
  ownedTransfer,
  publicTransfer,
  createBackup,
  uploadRestore,
  reviewRestore,
  applyRestore,
  downloadTransfer,
  type TransferRow,
} from "./site-transfers";
export async function transferHTTP(
  request: Request,
  action:
    "list" | "status" | "download" | "backup" | "upload" | "review" | "apply",
  id?: string,
) {
  const json = (data: unknown, status = 200) =>
    Response.json(data, {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  try {
    const user = await requireAdmin(request);
    if (request.method !== "GET") checkOrigin(request, config().origin);
    await initializeTransfers();
    const generation = request.headers.get("x-cms-generation");
    switch (action) {
      case "list":
        return json(
          (
            database()
              .prepare(
                "SELECT * FROM site_transfers WHERE admin_id=? ORDER BY created_at DESC LIMIT 30",
              )
              .all(user.id) as TransferRow[]
          ).map(publicTransfer),
        );
      case "status":
        return json(publicTransfer(ownedTransfer(database(), id!, user.id)));
      case "download":
        return await downloadTransfer(id!, user.id);
      case "backup":
        return json(await createBackup(user.id, generation), 202);
      case "upload":
        return json(await uploadRestore(request, user.id), 202);
      case "review":
        return json(reviewRestore(id!, user.id, generation));
      case "apply": {
        const body = z
          .object({
            expectedRevision: z.string().regex(/^[a-f0-9]{64}$/),
            confirmation: z.literal("PULIHKAN"),
          })
          .strict()
          .parse(await readJson(request));
        return json(
          applyRestore(id!, user.id, generation, body.expectedRevision),
          202,
        );
      }
    }
  } catch (e) {
    if (e instanceof HttpError)
      return json(
        {
          error: e.message,
          ...(e instanceof CMSStateError ? { code: e.code } : {}),
        },
        e.status,
      );
    if (e instanceof ZodError)
      return json(
        { error: "Permintaan tidak valid. Periksa konfirmasi pemulihan." },
        400,
      );
    console.error(
      "Website transfer request failed",
      e instanceof Error ? e.name : "Unknown",
    );
    return json({ error: "Proses belum berhasil. Coba kembali." }, 500);
  }
}
