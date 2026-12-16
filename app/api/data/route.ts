import { respond } from "@/lib/http";
import { getAccount } from "@/lib/commerce";
export const dynamic = "force-dynamic";
export async function GET() {
  return respond(() => getAccount("alex"));
}
