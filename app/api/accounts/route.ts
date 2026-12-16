import { body, respond, AppError, text } from "@/lib/http";
import { listAccounts, getAccount } from "@/lib/commerce";
import { demoPassword } from "@/lib/contracts";
export const dynamic = "force-dynamic";
export async function GET() {
  return respond(listAccounts);
}
export async function POST(request: Request) {
  return respond(async () => {
    const data = await body(request);
    const email = text(data.email, "Email").toLowerCase();
    if (data.password !== demoPassword)
      throw new AppError(
        400,
        "INVALID_LOGIN",
        "Use a demo account and password plentiful-demo.",
      );
    const accounts = await listAccounts();
    const found = accounts.find((a) => a.email.toLowerCase() === email);
    if (!found)
      throw new AppError(400, "INVALID_LOGIN", "Demo account not found.");
    return getAccount(found.id);
  });
}
