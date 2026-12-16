import { getData } from '@/lib/db';
export const dynamic = 'force-dynamic';
export async function GET() {
 try { return Response.json(await getData()); }
 catch { return Response.json({error:'We couldn’t connect to the database. Start PostgreSQL with docker compose up -d, then try again.'},{status:503}); }
}
