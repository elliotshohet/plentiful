import { readJson, respond } from "@/lib/http";
import { importBrowserAccounts } from "@/lib/import-accounts";
import { requireIdentity } from "@/lib/session";
import { prisma } from "@/lib/prisma";
export async function POST(request: Request) {
  return respond(async () => {
    await requireIdentity(request, "customer");
    const result = await importBrowserAccounts(await readJson(request));
    const accounts = await prisma.customer.findMany({
      where: { id: { in: result.imported } },
      select: { id: true, name: true, email: true },
    });
    return { ...result, accounts };
  });
}
