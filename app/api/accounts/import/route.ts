import { readJson, respond } from "@/lib/http";
import { importBrowserAccounts } from "@/lib/import-accounts";
export async function POST(request: Request) {
  return respond(async () => importBrowserAccounts(await readJson(request)));
}
