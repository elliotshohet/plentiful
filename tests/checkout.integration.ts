import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { init, pool } from "../lib/db";
import {
  checkout,
  createBill,
  getAccount,
  patchAccount,
  merchantData,
  adminData,
  transaction,
} from "../lib/commerce";
import { POST } from "../app/api/checkout/route";
import { respond } from "../lib/http";
import { importBrowserAccounts } from "../lib/import-accounts";

after(async () => {
  await pool.end();
  const { prisma } = await import("../lib/prisma");
  await prisma.$disconnect();
});
async function customer() {
  await init();
  const id = "test-" + randomUUID();
  await pool.query(
    "INSERT INTO customers (id,name,email) VALUES ($1,'Test Customer',$2)",
    [id, id + "@example.test"],
  );
  await pool.query(
    "INSERT INTO reward_ledger (customer_id,amount,kind) VALUES ($1,4200,'opening')",
    [id],
  );
  return id;
}
async function bill(customerId: string, itemIndex = 0, quantity = 1) {
  return createBill({
    customerId,
    merchantId: "merchant-17",
    itemIndex,
    quantity,
    draftKey: randomUUID(),
  });
}
function input(customerId: string, billId: string, rewards = 0) {
  return {
    customerId,
    billId,
    rewards,
    requestKey: randomUUID(),
    cardId: "everyday",
    simulateFailure: false,
  };
}
test("server prices bills and rejects changed draft references", async () => {
  const id = await customer(),
    key = randomUUID();
  const data = {
    customerId: id,
    merchantId: "merchant-17",
    itemIndex: 0,
    quantity: 2,
    draftKey: key,
    total: 1,
  };
  const first = await createBill(data);
  assert.equal(first.total, 3600);
  assert.equal((await createBill(data)).id, first.id);
  await assert.rejects(createBill({ ...data, quantity: 3 }), {
    code: "KEY_CONFLICT",
  });
  await assert.rejects(createBill({ ...data, quantity: -1 }), {
    code: "INVALID_REQUEST",
  });
});
test("mixed funding records exact receipt, immutable ledger, and one response on replay", async () => {
  const id = await customer(),
    b = await bill(id, 0, 2),
    request = input(id, b.id, 1000);
  const result = await checkout(request);
  assert.equal(result.status, 200);
  assert.equal(result.data.receipt?.card, 2600);
  assert.equal(result.data.receipt?.earned, 780);
  assert.equal((await getAccount(id)).balance, 3980);
  // Simulate losing the success response: repeat the exact request.
  assert.deepEqual(await checkout(request), result);
  await assert.rejects(checkout({ ...request, rewards: 0 }), {
    code: "KEY_CONFLICT",
  });
  assert.equal((await getAccount(id)).purchases.length, 1);
  const entries = (
    await pool.query(
      "SELECT amount,kind FROM reward_ledger WHERE payment_id=$1 ORDER BY amount",
      [result.data.receipt!.id],
    )
  ).rows;
  assert.deepEqual(entries, [
    { amount: -1000, kind: "redeemed" },
    { amount: 780, kind: "earned" },
  ]);
  await assert.rejects(
    pool.query("UPDATE reward_ledger SET amount=0 WHERE payment_id=$1", [
      result.data.receipt!.id,
    ]),
  );
  await assert.rejects(
    pool.query(
      "INSERT INTO reward_ledger (customer_id,payment_id,amount,kind) VALUES ($1,$2,780,'earned')",
      [id, result.data.receipt!.id],
    ),
  );
});
test("decline is persisted once, leaves funds unchanged, and can retry with a new reference", async () => {
  const id = await customer(),
    b = await bill(id),
    request = { ...input(id, b.id, 500), simulateFailure: true };
  const declined = await checkout(request);
  assert.equal(declined.status, 402);
  assert.deepEqual(await checkout(request), declined);
  const state = await getAccount(id);
  assert.equal(state.balance, 4200);
  assert.equal(state.purchases.length, 0);
  assert.equal(state.attempts.length, 1);
  assert.equal(
    (await pool.query("SELECT status FROM bills WHERE id=$1", [b.id])).rows[0]
      .status,
    "draft",
  );
  const paid = await checkout({
    ...request,
    simulateFailure: false,
    requestKey: randomUUID(),
  });
  assert.equal(paid.status, 200);
  assert.equal((await getAccount(id)).attempts.length, 2);
});
test("concurrent repeat submissions and different references pay the same bill once", async () => {
  const id = await customer(),
    b = await bill(id),
    request = input(id, b.id);
  const results = await Promise.all([
    checkout(request),
    checkout(request),
    checkout({ ...request, requestKey: randomUUID() }),
  ]);
  assert.deepEqual(results[0].data.receipt, results[1].data.receipt);
  assert.deepEqual(results[0].data.receipt, results[2].data.receipt);
  assert.equal((await getAccount(id)).purchases.length, 1);
});
test("concurrent bills cannot overspend shared rewards", async () => {
  const id = await customer(),
    a = await bill(id, 0, 2),
    b = await bill(id, 0, 2);
  const results = await Promise.allSettled([
    checkout(input(id, a.id, 3600)),
    checkout(input(id, b.id, 3600)),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const failed = results.find(
    (r) => r.status === "rejected",
  ) as PromiseRejectedResult;
  assert.equal(failed.reason.code, "BALANCE_CHANGED");
  const account = await getAccount(id);
  assert.equal(account.balance, 600);
  assert.equal(account.purchases[0].card, 0);
  assert.equal(account.purchases[0].earned, 0);
});
test("profile and settings writes concurrent with payments preserve financial records", async () => {
  const id = await customer(),
    b = await bill(id);
  await Promise.all([
    checkout(input(id, b.id, 1000)),
    patchAccount(id, { name: "Updated Name" }),
    patchAccount(id, { preferences: { autoCredit: true } }),
  ]);
  const account = await getAccount(id);
  assert.equal(account.name, "Updated Name");
  assert.equal(account.preferences.autoCredit, true);
  assert.equal(account.purchases.length, 1);
  assert.equal(account.balance, 3440);
  await assert.rejects(patchAccount(id, { balance: 999999 }), {
    code: "INVALID_REQUEST",
  });
});
test("rollback after payment insert leaves no partial financial state", async () => {
  const id = await customer(),
    b = await bill(id),
    request = input(id, b.id, 1000);
  await assert.rejects(
    checkout(request, async () => {
      throw new Error("Injected failure after payment insert");
    }),
  );
  let state = await getAccount(id);
  assert.equal(state.balance, 4200);
  assert.equal(state.purchases.length, 0);
  assert.equal(state.attempts.length, 0);
  assert.equal(
    (await pool.query("SELECT status FROM bills WHERE id=$1", [b.id])).rows[0]
      .status,
    "draft",
  );
  await checkout(request);
  state = await getAccount(id);
  assert.equal(state.purchases.length, 1);
});
test("ownership checks prevent paying another demo customer's bill", async () => {
  const id = await customer(),
    other = await customer(),
    b = await bill(id);
  await assert.rejects(checkout(input(other, b.id)), {
    code: "BILL_NOT_FOUND",
  });
  assert.equal((await getAccount(id)).balance, 4200);
  assert.equal((await getAccount(other)).purchases.length, 0);
});
test("HTTP validates malformed JSON and preserves error categories", async () => {
  for (const data of [null, [], {}, { customerId: "alex", rewards: -1 }]) {
    const response = await POST(
      new Request("http://localhost/api/checkout", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    );
    assert.equal(response.status, 400);
  }
  const malformed = await POST(
    new Request("http://localhost/api/checkout", { method: "POST", body: "{" }),
  );
  assert.equal(malformed.status, 400);
  const id = await customer(),
    b = await bill(id);
  const { auth } = await import("../lib/auth");
  const authRequest = (path: string, data: unknown) =>
    auth.handler(
      new Request("http://localhost:3000/api/auth/" + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify(data),
      }),
    );
  await authRequest("email-otp/send-verification-otp", {
    email: id + "@example.test",
    type: "sign-in",
  });
  const signed = await authRequest("sign-in/email-otp", {
    email: id + "@example.test",
    otp: "00000",
  });
  const cookie = signed.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  const declined = await POST(
    new Request("http://localhost/api/checkout", {
      method: "POST",
      headers: { cookie },
      body: JSON.stringify({ ...input(id, b.id), simulateFailure: true }),
    }),
  );
  assert.equal(declined.status, 402);
});
test("unexpected infrastructure failures return retryable 503 responses", async () => {
  const log = console.error;
  console.error = () => {};
  try {
    const response = await respond(async () => {
      throw Object.assign(new Error("Connection terminated"), {
        code: "08006",
      });
    });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, "UNAVAILABLE");
  } finally {
    console.error = log;
  }
});
test("database commit refuses payments without matching reward ledger entries", async () => {
  const id = await customer(),
    b = await bill(id);
  await assert.rejects(
    transaction(async (c) => {
      await c.query(
        "INSERT INTO payments (id,bill_id,total,card,rewards,earned) VALUES ($1,$2,1800,1800,0,540)",
        [randomUUID(), b.id],
      );
      await c.query("UPDATE bills SET status='paid' WHERE id=$1", [b.id]);
    }),
  );
});
test("historical browser accounts import once with reconciled orders and balances", async () => {
  const archive = [
    {
      id: "old-alex",
      name: "Old Alex",
      email: "old@example.test",
      avatar: "🌿",
      openingCredit: 1860,
      purchases: [
        {
          id: "seed-old",
          merchant: "Juniper Hair Co.",
          item: "Cut & blowout",
          quantity: 1,
          date: "2026-12-12T18:00:00.000Z",
          total: 7800,
          card: 7800,
          rewards: 0,
          earned: 2340,
          cardLabel: "Demo 4242",
        },
      ],
    },
  ];
  const first = await importBrowserAccounts(archive);
  assert.deepEqual(await importBrowserAccounts(archive), first);
  const imported = await getAccount(first.imported[0]);
  assert.equal(imported.balance, 4200);
  assert.equal(imported.purchases.length, 1);
  await assert.rejects(
    importBrowserAccounts([{ ...archive[0], openingCredit: 9000 }]),
    { code: "IMPORT_CONFLICT" },
  );
  assert.equal((await getAccount(first.imported[0])).balance, 4200);
});
test("invalid browser archives rollback the whole import", async () => {
  const archive = [
    {
      id: "bad",
      name: "Old",
      email: "old@example.test",
      openingCredit: 0,
      purchases: [
        {
          id: "bad-payment",
          merchant: "Juniper Hair Co.",
          item: "Cut & blowout",
          quantity: 1,
          date: "2026-12-12",
          total: 7800,
          card: 7800,
          rewards: 0,
          earned: 999,
          cardLabel: "Demo",
        },
      ],
    },
  ];
  await assert.rejects(importBrowserAccounts(archive), {
    code: "INVALID_IMPORT",
  });
  assert.equal(
    (
      await pool.query(
        "SELECT COUNT(*) AS n FROM customers WHERE id='browser-bad'",
      )
    ).rows[0].n,
    "0",
  );
});
test("schema bootstrap across another process preserves existing payment records", async () => {
  const before = await getAccount("alex");
  const processResult = spawnSync(
    process.execPath,
    ["--import", "tsx", "scripts/seed.ts"],
    { env: process.env, encoding: "utf8" },
  );
  assert.equal(processResult.status, 0, processResult.stderr);
  const after = await getAccount("alex");
  assert.deepEqual(after, before);
});
test("all persisted payments reconcile and balances remain nonnegative", async () => {
  const data = await merchantData();
  assert.deepEqual(data.reconciliation, []);
  assert.deepEqual(data.negativeBalances, []);
  assert(data.bills.some((b) => b.status === "paid"));
});

test("admin reporting reconciles totals, avoids ledger join duplication, and never changes accounts", async () => {
  const before = await getAccount("alex");
  const data = await adminData();
  assert.equal(data.totals.gross, data.totals.card + data.totals.redeemed);
  assert.equal(
    data.totals.payments,
    data.customers.reduce((sum, c) => sum + c.orders, 0),
  );
  assert.equal(
    data.totals.gross,
    data.merchants.reduce((sum, m) => sum + m.gross, 0),
  );
  assert.equal(
    data.totals.outstandingCredit,
    data.customers.reduce((sum, c) => sum + c.balance, 0),
  );
  assert.equal(
    data.totals.pendingBills,
    data.merchants.reduce((sum, m) => sum + m.pending, 0),
  );
  assert.equal(
    data.totals.declinedAttempts,
    data.attempts.filter((a) => a.outcome === "declined").length,
  );
  assert.deepEqual(data.issues, { invalidPayments: [], negativeBalances: [] });
  const alex = data.customers.find((c) => c.id === "alex")!;
  assert.equal(alex.balance, before.balance);
  assert.equal(alex.orders, before.purchases.length);
  assert.deepEqual(await getAccount("alex"), before);
});

test("draft cancellation preserves audit history and collectible counts", async () => {
  const id = await customer(),
    b = await bill(id);
  const { cancelDraft } = await import("../lib/commerce");
  assert.equal(b.status, "draft");
  await cancelDraft(id, b.id);
  await cancelDraft(id, b.id);
  await assert.rejects(checkout(input(id, b.id)), { code: "BILL_CLOSED" });
  assert.equal(
    (await pool.query("SELECT status FROM bills WHERE id=$1", [b.id])).rows[0]
      .status,
    "cancelled",
  );
  assert.equal((await getAccount(id)).balance, 4200);
});
test("merchant renames leave historical receipt snapshots unchanged", async () => {
  const id = await customer(),
    b = await bill(id),
    request = input(id, b.id);
  const before = await checkout(request);
  const original = (
    await pool.query("SELECT name FROM merchants WHERE id='merchant-17'")
  ).rows[0].name;
  try {
    await pool.query(
      "UPDATE merchants SET name='Renamed Coffee' WHERE id='merchant-17'",
    );
    const after = await getAccount(id);
    assert.equal(after.purchases[0].merchant, before.data.receipt!.merchant);
  } finally {
    await pool.query("UPDATE merchants SET name=$1 WHERE id='merchant-17'", [
      original,
    ]);
  }
});
test("paid bills without payments are detected and cannot commit", async () => {
  const id = await customer();
  await assert.rejects(
    transaction(async (c) => {
      const ref = randomUUID();
      await c.query(
        "INSERT INTO bills(id,customer_id,merchant_id,total,status) VALUES ($1,$2,'merchant-17',100,'paid')",
        [ref, id],
      );
      const issues = (
        await c.query("SELECT kind FROM accounting_issues WHERE bill_id=$1", [
          ref,
        ])
      ).rows;
      assert.deepEqual(issues, [{ kind: "paid_bill_without_payment" }]);
    }),
  );
});
test("server filters find old records beyond 500 and cursors preserve microsecond ordering", async () => {
  const id = await customer(),
    prefix = randomUUID();
  await transaction(async (c) => {
    await c.query(
      "INSERT INTO bills(id,customer_id,merchant_id,total,status,created_at) SELECT $1||lpad(n::text,6,'0'),$2,'merchant-17',1,'paid',NOW()+n*INTERVAL '1 microsecond' FROM generate_series(1,501)n",
      [prefix, id],
    );
    await c.query(
      "INSERT INTO payments(id,bill_id,total,card,rewards,earned,created_at) SELECT $1||lpad(n::text,6,'0'),$1||lpad(n::text,6,'0'),1,1,0,0,NOW()+n*INTERVAL '1 microsecond' FROM generate_series(1,501)n",
      [prefix],
    );
  });
  const { report } = await import("../lib/reporting");
  let cursor = "",
    ids: string[] = [];
  do {
    const page = await report({
      kind: "payments",
      customer: id,
      limit: 37,
      cursor,
    });
    ids.push(...page.rows.map((p) => String(p.id)));
    cursor = page.nextCursor ?? "";
    assert.equal(page.total, 501);
    assert.equal(page.filteredTotal, 501);
  } while (cursor);
  assert.equal(new Set(ids).size, 501);
  const oldest = await report({
    kind: "payments",
    customer: id,
    q: prefix + "000001",
    limit: 100,
  });
  assert(oldest.rows.some((p) => p.id === prefix + "000001"));
  const account = await getAccount(id);
  assert.equal(account.summary.orders, 501);
  assert.equal(account.purchases.length, 25);
  await assert.rejects(report({ kind: "payments", cursor: "invalid" }), {
    code: "INVALID_CURSOR",
  });
  await assert.rejects(report({ kind: "payments", limit: 1000 }), {
    code: "INVALID_FILTER",
  });
});
test("payload size is bounded and responses carry correlation references", async () => {
  const response = await POST(
    new Request("http://localhost/api/checkout", {
      method: "POST",
      body: "x".repeat(256 * 1024 + 1),
    }),
  );
  assert.equal(response.status, 413);
  assert(response.headers.get("x-request-id"));
});
test("runtime checkout works without schema alteration privileges", async () => {
  const role = "plentiful_runtime_" + Date.now(),
    password = randomUUID();
  const url = new URL(process.env.DATABASE_URL!);
  url.username = role;
  url.password = password;
  await pool.query(
    'CREATE ROLE "' + role + "\" LOGIN PASSWORD '" + password + "'",
  );
  try {
    await pool.query('GRANT USAGE ON SCHEMA public TO "' + role + '"');
    await pool.query(
      'GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA public TO "' +
        role +
        '"',
    );
    await pool.query(
      'GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO "' + role + '"',
    );
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/runtime-smoke.ts"],
      { env: { ...process.env, DATABASE_URL: url.href }, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
  } finally {
    await pool.query('DROP OWNED BY "' + role + '"');
    await pool.query('DROP ROLE "' + role + '"');
  }
});

test("additive upgrade preserves populated legacy bills, receipts, and balances", async () => {
  const { readFile } = await import("node:fs/promises");
  const { default: pg } = await import("pg");
  const database = "plentiful_upgrade_" + randomUUID().replaceAll("-", "");
  const url = new URL(process.env.DATABASE_URL!);
  url.pathname = "/" + database;
  await pool.query(`CREATE DATABASE "${database}"`);
  const old = new pg.Client({ connectionString: url.href });
  await old.connect();
  try {
    await old.query(await readFile("migrations/000_base.sql", "utf8"));
    await old.query(await readFile("migrations/001_marketplace.sql", "utf8"));
    await old.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations(version TEXT PRIMARY KEY);INSERT INTO schema_migrations VALUES ('001_marketplace')",
    );
    await old.query("BEGIN");
    await old.query(
      "INSERT INTO customers(id,name,email) VALUES ('legacy','Legacy','legacy@example.test');INSERT INTO merchants VALUES ('legacy-store','Original Store','Coffee');INSERT INTO bills(id,customer_id,merchant_id,total,status) VALUES ('legacy-bill','legacy','legacy-store',1000,'paid');INSERT INTO payments(id,bill_id,total,card,rewards,earned) VALUES ('legacy-payment','legacy-bill',1000,1000,0,300);INSERT INTO reward_ledger(customer_id,payment_id,amount,kind) VALUES ('legacy','legacy-payment',300,'earned')",
    );
    await old.query("COMMIT");
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/migrate.ts"],
      { env: { ...process.env, DATABASE_URL: url.href }, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      (await old.query("SELECT merchant_name FROM bills")).rows[0]
        .merchant_name,
      "Original Store",
    );
    assert.equal(
      (await old.query("SELECT SUM(amount)::int AS balance FROM reward_ledger"))
        .rows[0].balance,
      300,
    );
    assert.equal(
      (await old.query("SELECT COUNT(*)::int AS n FROM accounting_issues"))
        .rows[0].n,
      0,
    );
    assert.equal(
      (await old.query("SELECT total FROM payments")).rows[0].total,
      1000,
    );
  } finally {
    await old.end();
    await pool.query(`DROP DATABASE "${database}" WITH (FORCE)`);
  }
});

test("demo roles remain separate and cannot create or fund customer bills", async () => {
  const merchant = await getAccount("merchant-demo"),
    admin = await getAccount("admin-demo");
  assert.equal(merchant.role, "merchant");
  assert.equal(merchant.merchantId, "merchant-1");
  assert.equal(admin.role, "admin");
  for (const id of [merchant.id, admin.id]) {
    await assert.rejects(
      createBill({
        customerId: id,
        merchantId: "merchant-17",
        itemIndex: 0,
        quantity: 1,
        draftKey: randomUUID(),
      }),
      { code: "CUSTOMER_REQUIRED" },
    );
    const customerId = await customer(),
      b = await bill(customerId);
    await assert.rejects(checkout(input(id, b.id)), {
      code: "CUSTOMER_REQUIRED",
    });
    await assert.rejects(patchAccount(id, { role: "customer" }), {
      code: "INVALID_REQUEST",
    });
  }
  const { POST: login } = await import("../app/api/accounts/route");
  const response = await login(
    new Request("http://localhost/api/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: merchant.email,
        password: "plentiful-demo",
        role: "customer",
      }),
    }),
  );
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "EMAIL_CODE_REQUIRED");
});
