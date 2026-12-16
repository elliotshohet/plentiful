import { pool, init } from "@/lib/db";
import { respond } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  return respond(async () => {
    await init();
    await pool.query("SELECT 1");
    return { status: "ready", payments: "simulated" };
  });
}
