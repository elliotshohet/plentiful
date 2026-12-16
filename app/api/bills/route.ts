import { body, respond } from "@/lib/http";
import { createBill } from "@/lib/commerce";
import { requireIdentity } from "@/lib/session";
export async function POST(request: Request) {
  return respond(async () => {
    const data = await body(request),
      account = await requireIdentity(request, "customer");
    return createBill({ ...data, customerId: account.id });
  });
}
