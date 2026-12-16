import { report } from "@/lib/reporting";
import { respond } from "@/lib/http";
export async function GET(request: Request) {
  return respond(() =>
    report(Object.fromEntries(new URL(request.url).searchParams)),
  );
}
