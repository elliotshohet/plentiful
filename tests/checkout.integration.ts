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
  transaction,
} from "../lib/commerce";
import { POST } from "../app/api/checkout/route";
import { respond } from "../lib/http";
import { importBrowserAccounts } from "../lib/import-accounts";

after(async () => {
  await pool.end();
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
    "pending",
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
    "pending",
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
  const declined = await POST(
    new Request("http://localhost/api/checkout", {
      method: "POST",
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
