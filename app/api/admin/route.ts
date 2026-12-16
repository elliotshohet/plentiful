import { adminData } from "@/lib/commerce";
import { respond } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  return respond(() => adminData(true));
}
