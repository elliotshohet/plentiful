// Retired broad financial read: preserve the URL as a bounded report alias.
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const url = new URL(request.url);
  url.pathname = "/api/reports";
  url.searchParams.set("kind", "bills");
  return Response.redirect(url, 307);
}
