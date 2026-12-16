import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pool } from "./db";
import { demoMerchants } from "./demo-merchants";
import { mockMerchants } from "./mock-catalog";
export async function migrate() {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(937241)");
    await c.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY)",
    );
    await c.query(
      "ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum TEXT",
    );
    for (const file of (await readdir(join(process.cwd(), "migrations")))
      .filter((f) => /^\d+.*\.sql$/.test(f))
      .sort()) {
      const sql = await readFile(
        join(process.cwd(), "migrations", file),
        "utf8",
      );
      const checksum = createHash("sha256").update(sql).digest("hex"),
        version = file.slice(0, -4);
      const previous = (
        await c.query(
          "SELECT checksum FROM schema_migrations WHERE version=$1",
          [version],
        )
      ).rows[0];
      if (previous) {
        if (previous.checksum && previous.checksum !== checksum)
          throw new Error("Migration checksum changed: " + file);
        if (!previous.checksum)
          await c.query(
            "UPDATE schema_migrations SET checksum=$2 WHERE version=$1",
            [version, checksum],
          );
        continue;
      }
      await c.query(sql);
      await c.query(
        "INSERT INTO schema_migrations(version,checksum) VALUES ($1,$2)",
        [version, checksum],
      );
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
export async function seed() {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(937241)");
    await c.query(
      "INSERT INTO customers (id,name,email,avatar) VALUES ('alex','Alex Morgan','alex@example.test','🌿'),('jordan','Jordan Lee','jordan@example.test','🌊') ON CONFLICT(id) DO NOTHING",
    );
    for (const m of [...demoMerchants, ...mockMerchants])
      await c.query(
        "INSERT INTO merchants (id,name,category) VALUES ($1,$2,$3) ON CONFLICT(id) DO NOTHING",
        [m.id, m.name, m.category],
      );
    for (const [id, merchant, total] of [
      ["ST-1042", "sunday", 8600],
      ["FS-2081", "form", 6500],
    ]) {
      await c.query(
        "INSERT INTO bills (id,customer_id,merchant_id,total) VALUES ($1,'alex',$2,$3) ON CONFLICT(id) DO NOTHING",
        [id, merchant, total],
      );
    }
    // Seed historical payments once without altering existing ledgers or balances.
    for (const [id, bill, merchant, total, earned] of [
      ["demo-st", "ST-1036", "sunday", 8000, 2400],
      ["demo-fs", "FS-2074", "form", 6000, 1800],
    ] as const) {
      if ((await c.query("SELECT 1 FROM payments WHERE id=$1", [id])).rowCount)
        continue;
      await c.query(
        "INSERT INTO bills(id,customer_id,merchant_id,total,status) VALUES ($1,'alex',$2,$3,'paid') ON CONFLICT(id) DO NOTHING",
        [bill, merchant, total],
      );
      await c.query(
        "INSERT INTO payments(id,bill_id,total,card,rewards,earned) VALUES ($1,$2,$3,$3,0,$4)",
        [id, bill, total, earned],
      );
      await c.query(
        "INSERT INTO reward_ledger(customer_id,payment_id,amount,kind) VALUES ('alex',$1,$2,'earned')",
        [id, earned],
      );
    }
    await c.query(
      "INSERT INTO customers (id,name,email,avatar) VALUES ('newcomer','Taylor Chen','taylor@example.test','🌻') ON CONFLICT(id) DO NOTHING",
    );
    await c.query(
      `INSERT INTO customers(id,name,email,avatar,role,merchant_id) VALUES
      ('merchant-demo','Juniper Hair Co.','merchant@example.test','✂️','merchant','merchant-1'),
      ('admin-demo','Plentiful Operations','admin@example.test','🛡️','admin',NULL)
      ON CONFLICT(id) DO NOTHING`,
    );
    for (const [id, amount] of [
      ["alex", 0],
      ["jordan", 3600],
      ["newcomer", 0],
      ["merchant-demo", 0],
      ["admin-demo", 0],
    ])
      await c.query(
        "INSERT INTO reward_ledger(customer_id,amount,kind) SELECT $1,$2,'opening' WHERE NOT EXISTS(SELECT 1 FROM reward_ledger WHERE customer_id=$1 AND kind='opening')",
        [id, amount],
      );
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
