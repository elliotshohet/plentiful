import pg from "pg";
import { spawn } from "node:child_process";
const url = new URL(
  process.env.DATABASE_URL ??
    "postgresql://gather:gather@localhost:5432/gather",
);
const admin = new pg.Client({ connectionString: url.href });
await admin.connect();
const database = "plentiful_browser_" + process.pid;
async function run(args, env) {
  const child = spawn(process.execPath, args, { env, stdio: "inherit" });
  const code = await new Promise((resolve) =>
    child.once("exit", (c) => resolve(c ?? 1)),
  );
  if (code !== 0)
    throw new Error("Browser verification command failed with " + code);
}
try {
  await admin.query(`CREATE DATABASE "${database}"`);
  url.pathname = "/" + database;
  const env = {
    ...process.env,
    DATABASE_URL: url.href,
    LOG_LEVEL: "silent",
    AUTH_ISOLATED_TEST: "1",
    BETTER_AUTH_URL: "http://127.0.0.1:3137",
  };
  await run(["--import", "tsx", "scripts/seed.ts"], env);
  await run(
    ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)],
    env,
  );
} finally {
  await admin.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
  await admin.end();
}
