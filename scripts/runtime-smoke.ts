import assert from "node:assert/strict";
import { getAccount, createBill, checkout } from "../lib/commerce";
import { pool } from "../lib/db";
import { randomUUID } from "node:crypto";
try {
  const account = await getAccount("alex");
  assert(account.id === "alex");
  const bill = await createBill({
    customerId: "alex",
    merchantId: "merchant-17",
    itemIndex: 0,
    quantity: 1,
    draftKey: randomUUID(),
  });
  const result = await checkout({
    customerId: "alex",
    billId: bill.id,
    rewards: 0,
    requestKey: randomUUID(),
    cardId: "everyday",
    simulateFailure: false,
  });
  assert(result.data.receipt);
  await assert.rejects(
    pool.query("ALTER TABLE customers ADD COLUMN forbidden TEXT"),
  );
} finally {
  await pool.end();
}
