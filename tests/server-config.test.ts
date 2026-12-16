import { test } from "node:test";
import assert from "node:assert/strict";
import { authConfiguration, databaseURL } from "../lib/server-config";
const secret = "deployment-test-secret-12345678901234567890";
test("local development keeps its existing origin and database defaults", () => {
  assert.equal(authConfiguration({}).baseURL, "http://localhost:3000");
  assert.equal(
    databaseURL({}),
    "postgresql://gather:gather@localhost:5432/gather",
  );
  assert.equal(
    authConfiguration({ BETTER_AUTH_URL: "http://127.0.0.1:3137/" }).baseURL,
    "http://127.0.0.1:3137",
  );
});
test("Vercel uses its stable production origin and exact deployment origins", () => {
  const config = authConfiguration({
    VERCEL: "1",
    VERCEL_ENV: "production",
    VERCEL_URL: "plentiful-hash-team.vercel.app",
    VERCEL_PROJECT_PRODUCTION_URL: "plentiful.vercel.app",
    BETTER_AUTH_SECRET: secret,
  });
  assert.equal(config.baseURL, "https://plentiful.vercel.app");
  assert.deepEqual(config.trustedOrigins, [
    "https://plentiful.vercel.app",
    "https://plentiful-hash-team.vercel.app",
  ]);
  const preview = authConfiguration({
    VERCEL: "1",
    VERCEL_ENV: "preview",
    VERCEL_URL: "plentiful-preview.vercel.app",
    VERCEL_PROJECT_PRODUCTION_URL: "plentiful.vercel.app",
    BETTER_AUTH_SECRET: secret,
  });
  assert.equal(preview.baseURL, "https://plentiful-preview.vercel.app");
});
test("hosted deployment refuses missing/local database and insecure auth configuration", () => {
  assert.throws(() => databaseURL({ VERCEL: "1" }), /hosted PostgreSQL/);
  assert.throws(
    () =>
      databaseURL({
        VERCEL: "1",
        DATABASE_URL: "postgresql://user:password@localhost/db",
      }),
    /not localhost/,
  );
  assert.throws(
    () =>
      authConfiguration({ VERCEL: "1", VERCEL_URL: "plentiful.vercel.app" }),
    /BETTER_AUTH_SECRET/,
  );
  assert.throws(
    () =>
      authConfiguration({
        VERCEL: "1",
        BETTER_AUTH_URL: "http://localhost:3000",
        BETTER_AUTH_SECRET: secret,
      }),
    /public HTTPS/,
  );
  assert.equal(
    databaseURL({
      VERCEL: "1",
      DATABASE_URL:
        "postgresql://user:password@db.example.test/db?sslmode=require",
    }),
    "postgresql://user:password@db.example.test/db?sslmode=require",
  );
});
