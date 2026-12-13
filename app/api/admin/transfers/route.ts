import { transferHTTP } from "@/lib/transfer-http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return transferHTTP(request, "list");
}
