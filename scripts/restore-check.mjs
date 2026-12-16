import pg from "pg";
import { spawn } from "node:child_process";
import { createWriteStream, createReadStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const url = new URL(
  process.env.DATABASE_URL ??
    "postgresql://gather:gather@localhost:5432/gather",
);
const admin = new pg.Client({ connectionString: url.href });
await admin.connect();
const database = "plentiful_restore_" + process.pid,
  dir = await mkdtemp(join(tmpdir(), "plentiful-backup-")),
  file = join(dir, "backup.dump");
const env = {
  ...process.env,
  PGHOST: url.hostname,
  PGPORT: url.port || "5432",
  PGUSER: decodeURIComponent(url.username),
  PGPASSWORD: decodeURIComponent(url.password),
  PGDATABASE: url.pathname.slice(1),
};
async function docker(command, args, { input, output, databaseName } = {}) {
  const child = spawn(
    "docker",
    [
      "run",
      "--rm",
      "-i",
      "--network",
      "host",
      ...["PGHOST", "PGPORT", "PGUSER", "PGPASSWORD", "PGDATABASE"].flatMap(
        (k) => ["-e", k],
      ),
      "postgres:17-alpine",
      command,
      ...args,
    ],
    {
      env: { ...env, PGDATABASE: databaseName ?? env.PGDATABASE },
      stdio: ["pipe", output ? "pipe" : "inherit", "inherit"],
    },
  );
  if (input) createReadStream(input).pipe(child.stdin);
  else child.stdin.end();
  let closed = Promise.resolve();
  if (output) {
    const stream = createWriteStream(output);
    closed = new Promise((resolve, reject) => {
      stream.once("finish", resolve);
      stream.once("error", reject);
    });
    child.stdout.pipe(stream);
  }
  const code = await new Promise((resolve) => child.once("exit", resolve));
  await closed;
  if (code !== 0) throw new Error(command + " failed with " + code);
}
async function summary(c) {
  return (
    await c.query(
      "SELECT (SELECT COUNT(*)::text FROM payments) AS payments,(SELECT COUNT(*)::text FROM bills) AS bills,(SELECT COUNT(*)::text FROM reward_ledger) AS entries,(SELECT COALESCE(SUM(amount),0)::text FROM reward_ledger) AS balance,(SELECT COUNT(*)::text FROM accounting_issues) AS issues",
    )
  ).rows[0];
}
try {
  await admin.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  const snapshot = (await admin.query("SELECT pg_export_snapshot() AS id"))
    .rows[0].id;
  const before = await summary(admin);
  await docker(
    "pg_dump",
    ["--format=custom", "--no-owner", "--snapshot=" + snapshot],
    { output: file },
  );
  await admin.query("COMMIT");
  await admin.query(`CREATE DATABASE "${database}"`);
  await docker(
    "pg_restore",
    ["--no-owner", "--exit-on-error", "--dbname=" + database],
    { input: file, databaseName: database },
  );
  const restoredUrl = new URL(url);
  restoredUrl.pathname = "/" + database;
  const restored = new pg.Client({ connectionString: restoredUrl.href });
  await restored.connect();
  try {
    assert.deepEqual(await summary(restored), before);
    assert.equal(
      (await restored.query("SELECT COUNT(*)::int AS n FROM accounting_issues"))
        .rows[0].n,
      0,
    );
    assert.equal(
      (
        await restored.query(
          "SELECT COUNT(*)::int AS n FROM (SELECT customer_id FROM reward_ledger GROUP BY customer_id HAVING SUM(amount)<0) x",
        )
      ).rows[0].n,
      0,
    );
    console.log(
      "Backup restored to an isolated database; counts, balances, and reconciliation match.",
      before,
    );
  } finally {
    await restored.end();
  }
} finally {
  await admin.query("ROLLBACK");
  await admin.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
  await admin.end();
  await rm(dir, { recursive: true, force: true });
}
