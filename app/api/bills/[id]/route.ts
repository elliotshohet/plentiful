import { cancelDraft } from "@/lib/commerce";
import { respond, body } from "@/lib/http";
import { requireIdentity } from "@/lib/session";
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return respond(async () => {
    await body(request);
    const account = await requireIdentity(request, "customer");
    return cancelDraft(account.id, (await params).id);
  });
}
