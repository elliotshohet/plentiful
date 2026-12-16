import { report } from "@/lib/reporting";
import { respond, AppError } from "@/lib/http";
import { requireIdentity } from "@/lib/session";
export async function GET(request: Request) {
  return respond(async () => {
    const identity = await requireIdentity(request),
      filters = Object.fromEntries(new URL(request.url).searchParams);
    if (identity.role === "customer") {
      if (
        !["payments", "bills", "attempts", "ledger"].includes(
          filters.kind ?? "payments",
        )
      )
        throw new AppError(
          403,
          "REPORT_FORBIDDEN",
          "This report is not available.",
        );
      filters.customer = identity.id;
    } else if (identity.role === "merchant") {
      if (filters.kind === "merchants") {
        filters.merchant = identity.merchantId!;
      } else if (
        ["bills", "payments", "attempts", "ledger"].includes(
          filters.kind ?? "payments",
        )
      )
        filters.merchant = identity.merchantId!;
      else
        throw new AppError(
          403,
          "REPORT_FORBIDDEN",
          "This report is not available.",
        );
    }
    return report(filters);
  });
}
