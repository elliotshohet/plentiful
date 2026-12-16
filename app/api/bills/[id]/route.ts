import { cancelDraft } from "@/lib/commerce";
import { body, respond, text } from "@/lib/http";
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return respond(async () =>
    cancelDraft(
      text((await body(request)).customerId, "Account"),
      (await params).id,
    ),
  );
}
