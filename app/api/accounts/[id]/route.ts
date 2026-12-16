import { body, respond } from "@/lib/http";
import { getAccount, patchAccount } from "@/lib/commerce";
import { requireOwnAccount } from "@/lib/session";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return respond(async () => {
    const { id } = await context.params;
    await requireOwnAccount(request, id);
    return getAccount(id);
  });
}
export async function PATCH(request: Request, context: Context) {
  return respond(async () => {
    const { id } = await context.params;
    await requireOwnAccount(request, id);
    return patchAccount(id, await body(request));
  });
}
