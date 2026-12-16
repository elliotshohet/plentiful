import { test } from "node:test";
import assert from "node:assert/strict";
import { accountBalance, initialAccounts, recordPurchase } from "../lib/mock-accounts";

test("mock purchases redeem credit, earn only on card funding, and retry once", () => {
  const account = initialAccounts()[0];
  assert.equal(accountBalance(account), 4200);
  const purchase = { id:"test", merchant:"Demo", item:"Service", quantity:2, date:"2026-12-15", total:3600, rewards:1000, cardLabel:"Demo" };
  const updated = recordPurchase(account,purchase);
  assert.equal(accountBalance(updated),3980);
  assert.equal(updated.purchases[0].earned,780);
  assert.equal(recordPurchase(updated,purchase),updated);
  assert.equal(accountBalance(initialAccounts()[1]),3600);
});
test("mock account rejects overspending and fully credit funded bills earn zero", () => {
  const a = initialAccounts()[0];
  const purchase = { id:"full", merchant:"Demo", item:"Service", quantity:1, date:"2026-12-15", total:2000, rewards:2000, cardLabel:"Demo" };
  assert.equal(recordPurchase(a,purchase).purchases[0].earned,0);
  assert.throws(()=>recordPurchase(a,{...purchase,total:5000,rewards:5000}));
});
