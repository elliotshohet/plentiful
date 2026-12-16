import { body, respond } from "@/lib/http";
import { createBill } from "@/lib/commerce";
export async function POST(request: Request) {
  return respond(async () => createBill(await body(request)));
}
