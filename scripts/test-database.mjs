import pg from "pg";
import { spawn } from "node:child_process";
// Never run integration mutations against the developer's database.
const url = new URL(
  process.env.DATABASE_URL ??
    "postgresql://gather:gather@localhost:5432/gather",
);
const admin = new pg.Client({ connectionString: url.href });
await admin.connect();
const database = "plentiful_test_" + process.pid;
try {
  await admin.query(`CREATE DATABASE "${database}"`);
  url.pathname = "/" + database;
  const setup = spawn(
    process.execPath,
    ["--import", "tsx", "scripts/seed.ts"],
    {
      env: { ...process.env, DATABASE_URL: url.href, LOG_LEVEL: "silent" },
      stdio: "inherit",
    },
  );
  const setupCode = await new Promise((resolve) => setup.once("exit", resolve));
  if (setupCode !== 0) throw new Error("Test database setup failed");
  const child = spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      "--test",
      "tests/checkout.integration.ts",
      "tests/auth.integration.ts",
    ],
    {
      env: { ...process.env, DATABASE_URL: url.href, LOG_LEVEL: "silent" },
      stdio: "inherit",
    },
  );
  process.exitCode = await new Promise((resolve) =>
    child.once("exit", (code) => resolve(code ?? 1)),
  );
} finally {
  await admin.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
  await admin.end();
}
