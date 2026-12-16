import { respond } from "@/lib/http";
import { importBrowserAccounts } from "@/lib/import-accounts";
export async function POST(request: Request) {
  return respond(async () => {
    let data;
    try {
      data = await request.json();
    } catch {
      data = null;
    }
    return importBrowserAccounts(data);
  });
}
