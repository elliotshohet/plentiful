import { Pool } from "pg";
const databaseUrl =
  process.env.DATABASE_URL ??
  "postgresql://gather:gather@localhost:5432/gather";
new URL(databaseUrl);
const state = globalThis as unknown as { pool?: Pool };
export const pool = (state.pool ??= new Pool({
  connectionString: databaseUrl,
  max: 10,
  connectionTimeoutMillis: 3000,
  idleTimeoutMillis: 10000,
  statement_timeout: 5000,
  lock_timeout: 3000,
}));
export async function init() {
  // Request workers need only DML privileges; migrations run explicitly.
  const result = await pool.query(
    "SELECT 1 FROM schema_migrations WHERE version='004_email_auth'",
  );
  if (!result.rowCount) throw new Error("Database requires npm run db:migrate");
}
