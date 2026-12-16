import { init, pool } from "../lib/db";
await init();
console.log("Sample customer, merchants, bills, and reward ledger are ready.");
await pool.end();
