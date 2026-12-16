import pg from "pg";
import { spawn } from "node:child_process";
const url = new URL(
  process.env.DATABASE_URL ??
    "postgresql://gather:gather@localhost:5432/gather",
);
const admin = new pg.Client({ connectionString: url.href });
await admin.connect();
const database = "plentiful_benchmark_" + process.pid;
async function run(file) {
  const child = spawn(process.execPath, ["--import", "tsx", file], {
    env: { ...process.env, DATABASE_URL: url.href, LOG_LEVEL: "silent" },
    stdio: "inherit",
  });
  if ((await new Promise((resolve) => child.once("exit", resolve))) !== 0)
    throw new Error(file + " failed");
}
try {
  await admin.query(`CREATE DATABASE "${database}"`);
  url.pathname = "/" + database;
  await run("scripts/seed.ts");
  await run("scripts/benchmark.ts");
} finally {
  await admin.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
  await admin.end();
}
