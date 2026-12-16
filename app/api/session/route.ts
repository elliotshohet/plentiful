import { respond } from "@/lib/http";
import { sessionIdentity } from "@/lib/session";
import { getAccount } from "@/lib/commerce";
export async function GET(request: Request) {
  return respond(async () => {
    const identity = await sessionIdentity(request.headers);
    return { account: identity ? await getAccount(identity.id) : null };
  });
}
