import { migrate, seed } from "../lib/setup";
import { pool } from "../lib/db";
try {
  await migrate();
  await seed();
  console.log("Migrations and idempotent demo seed complete.");
} finally {
  await pool.end();
}
