import { body, respond } from "@/lib/http";
import { checkout } from "@/lib/commerce";
export async function POST(request: Request) {
  let status = 200;
  const response = await respond(async () => {
    const result = await checkout(await body(request));
    status = result.status;
    return result.data;
  });
  return response.ok && status !== 200
    ? new Response(response.body, { status, headers: response.headers })
    : response;
}
