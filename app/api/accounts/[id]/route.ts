import { body, respond } from "@/lib/http";
import { getAccount, patchAccount } from "@/lib/commerce";
type Context = { params: Promise<{ id: string }> };
export async function GET(_: Request, context: Context) {
  return respond(async () => getAccount((await context.params).id));
}
export async function PATCH(request: Request, context: Context) {
  return respond(async () =>
    patchAccount((await context.params).id, await body(request)),
  );
}
