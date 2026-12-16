import { body, respond, text } from "@/lib/http";
import { requireOwnAccount } from "@/lib/session";
import { checkout } from "@/lib/commerce";
export async function POST(request: Request) {
  let status = 200;
  const response = await respond(async () => {
    const data = await body(request);
    for (const field of ["customerId", "billId", "requestKey", "cardId"])
      text(data[field], field);
    await requireOwnAccount(request, text(data.customerId, "Account"));
    const result = await checkout(data);
    status = result.status;
    return result.data;
  });
  return response.ok && status !== 200
    ? new Response(response.body, { status, headers: response.headers })
    : response;
}
