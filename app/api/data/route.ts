import { respond } from "@/lib/http";
import { requireIdentity } from "@/lib/session";
import { getAccount } from "@/lib/commerce";
export async function GET(request: Request) {
  return respond(async () => getAccount((await requireIdentity(request)).id));
}
