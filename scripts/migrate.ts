import { migrate } from "../lib/setup";
import { pool } from "../lib/db";
try {
  await migrate();
  console.log("Migrations complete.");
} finally {
  await pool.end();
}
