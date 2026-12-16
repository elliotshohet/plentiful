import { respond, AppError } from "@/lib/http";
import { listAccounts } from "@/lib/commerce";
export const dynamic = "force-dynamic";
// Only fixture buttons are listed publicly; account details require a session.
export async function GET() {
  return respond(async () =>
    (await listAccounts()).filter((a) =>
      ["alex", "merchant-demo", "admin-demo"].includes(a.id),
    ),
  );
}
export async function POST(_request: Request) {
  return respond(() => {
    throw new AppError(
      400,
      "EMAIL_CODE_REQUIRED",
      "Sign in using your email address and verification code.",
    );
  });
}
