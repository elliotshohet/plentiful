import { respond, text } from "@/lib/http";
import { requireIdentity } from "@/lib/session";
import { getPurchase } from "@/lib/commerce";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return respond(async () => {
    const account = await requireIdentity(request, "customer");
    return getPurchase(text((await params).id, "Order reference"), account.id);
  });
}
