import { adminData } from "@/lib/commerce";
import { respond } from "@/lib/http";
import { requireIdentity } from "@/lib/session";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return respond(async () => {
    await requireIdentity(request, "admin");
    return adminData(true);
  });
}
