import { transferHTTP } from "@/lib/transfer-http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return transferHTTP(request, "download", (await context.params).id);
}
