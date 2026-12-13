import { transferHTTP } from "@/lib/transfer-http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return transferHTTP(request, "review", (await context.params).id);
}
