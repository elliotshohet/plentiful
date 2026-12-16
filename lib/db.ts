import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { mockMerchants } from "./mock-catalog";
import { demoMerchants } from "./demo-merchants";
import { Pool } from "pg";
const globalDb = globalThis as unknown as {
  pool?: Pool;
  ready?: Promise<void>;
};
export const pool = (globalDb.pool ??= new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgresql://gather:gather@localhost:5432/gather",
  connectionTimeoutMillis: 2500,
}));
export async function init() {
  if (!globalDb.ready)
    globalDb.ready = setup().catch((e) => {
      globalDb.ready = undefined;
      throw e;
    });
  return globalDb.ready;
}
async function setup() {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(937241)");
    await c.query(`
 CREATE TABLE IF NOT EXISTS customers (id TEXT PRIMARY KEY, name TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS merchants (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS bills (id TEXT PRIMARY KEY, customer_id TEXT REFERENCES customers(id), merchant_id TEXT REFERENCES merchants(id), total INTEGER NOT NULL CHECK(total>0), status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid')), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
 CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, bill_id TEXT UNIQUE REFERENCES bills(id), card INTEGER NOT NULL CHECK(card>=0), rewards INTEGER NOT NULL CHECK(rewards>=0), earned INTEGER NOT NULL CHECK(earned>=0), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
 CREATE TABLE IF NOT EXISTS reward_ledger (id BIGSERIAL PRIMARY KEY, customer_id TEXT REFERENCES customers(id), payment_id TEXT REFERENCES payments(id), amount INTEGER NOT NULL, kind TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
 ALTER TABLE customers ADD COLUMN IF NOT EXISTS email TEXT;
 INSERT INTO customers (id,name,email) VALUES ('alex','Alex Morgan','alex@example.test') ON CONFLICT (id) DO NOTHING;

 `);
    for (const merchant of demoMerchants) {
      await c.query(
        `INSERT INTO merchants (id, name, category) VALUES ($1, $2, $3)
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category`,
        [merchant.id, merchant.name, merchant.category],
      );
    }
    const migrated = await c.query(
      "SELECT to_regclass('public.schema_migrations') AS present",
    );
    if (!migrated.rows[0].present)
      await c.query(`
 INSERT INTO bills (id,customer_id,merchant_id,total,status) VALUES ('ST-1042','alex','sunday',8600,'pending'),('FS-2081','alex','form',6500,'pending'),('ST-1036','alex','sunday',8000,'paid'),('FS-2074','alex','form',6000,'paid') ON CONFLICT DO NOTHING;
 INSERT INTO payments (id,bill_id,card,rewards,earned,created_at) VALUES ('demo-st','ST-1036',8000,0,2400,NOW()-INTERVAL '4 days'),('demo-fs','FS-2074',6000,0,1800,NOW()-INTERVAL '9 days') ON CONFLICT DO NOTHING;

 INSERT INTO reward_ledger (customer_id,payment_id,amount,kind,created_at) SELECT 'alex','demo-st',2400,'earned',NOW()-INTERVAL '4 days' WHERE NOT EXISTS (SELECT 1 FROM reward_ledger WHERE payment_id='demo-st');
 INSERT INTO reward_ledger (customer_id,payment_id,amount,kind,created_at) SELECT 'alex','demo-fs',1800,'earned',NOW()-INTERVAL '9 days' WHERE NOT EXISTS (SELECT 1 FROM reward_ledger WHERE payment_id='demo-fs');
 `);
    const version = migrated.rows[0].present
      ? await c.query(
          "SELECT 1 FROM schema_migrations WHERE version='001_marketplace'",
        )
      : { rowCount: 0 };
    if (!version.rowCount)
      await c.query(
        await readFile(
          join(process.cwd(), "migrations/001_marketplace.sql"),
          "utf8",
        ),
      );
    for (const merchant of mockMerchants) {
      await c.query(
        "INSERT INTO merchants (id,name,category) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
        [merchant.id, merchant.name, merchant.category],
      );
    }
    await c.query(
      "INSERT INTO customers (id,name,email,avatar) VALUES ('jordan','Jordan Lee','jordan@example.test','🌊') ON CONFLICT DO NOTHING",
    );
    await c.query(
      "INSERT INTO reward_ledger (customer_id,amount,kind) SELECT 'jordan',3600,'opening' WHERE NOT EXISTS (SELECT 1 FROM reward_ledger WHERE customer_id='jordan' AND kind='opening')",
    );
    await c.query(
      "INSERT INTO reward_ledger (customer_id,amount,kind) SELECT 'alex',0,'opening' WHERE NOT EXISTS (SELECT 1 FROM reward_ledger WHERE customer_id='alex' AND kind='opening')",
    );
    await c.query(
      "INSERT INTO schema_migrations VALUES ('001_marketplace') ON CONFLICT DO NOTHING",
    );
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
