import { transferHTTP } from "@/lib/transfer-http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  return transferHTTP(request, "upload");
}
