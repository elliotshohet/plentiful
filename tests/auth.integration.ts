import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { auth } from "../lib/auth";
import { prisma } from "../lib/prisma";
import { pool } from "../lib/db";
import { sessionIdentity } from "../lib/session";
import { GET as sessionRoute } from "../app/api/session/route";
import { GET as accountRoute } from "../app/api/accounts/[id]/route";
import { GET as adminRoute } from "../app/api/admin/route";
import { GET as reportRoute } from "../app/api/reports/route";
after(async () => {
  await prisma.$disconnect();
  await pool.end();
});
const base = "http://localhost:3000";
async function call(path: string, body: Record<string, unknown>, cookie = "") {
  return auth.handler(
    new Request(base + "/api/auth/" + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: base,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}
async function login(email: string) {
  const sent = await call("email-otp/send-verification-otp", {
    email,
    type: "sign-in",
  });
  assert.equal(sent.status, 200, await sent.text());
  const response = await call("sign-in/email-otp", { email, otp: "00000" });
  assert.equal(response.status, 200, await response.clone().text());
  const cookie = response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  assert(cookie);
  return cookie;
}
function request(path: string, cookie: string) {
  return new Request(base + path, { headers: { cookie } });
}
test("any email signs in with 00000, provisions once, and starts with zero reward credit", async () => {
  const email = "new." + randomUUID() + "@example.test";
  const sent = await call("email-otp/send-verification-otp", {
    email,
    type: "sign-in",
  });
  assert.equal(sent.status, 200);
  const wrong = await call("sign-in/email-otp", { email, otp: "00001" });
  assert.equal(wrong.status, 400);
  assert.equal(await prisma.user.count({ where: { email } }), 0);
  const correct = await call("sign-in/email-otp", { email, otp: "00000" });
  assert.equal(correct.status, 200, await correct.clone().text());
  const cookie = correct.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; "),
    headers = new Headers({ cookie });
  const accounts = await Promise.all([
    sessionIdentity(headers),
    sessionIdentity(headers),
    sessionIdentity(headers),
  ]);
  assert(accounts[0]);
  assert(accounts.every((a) => a!.id === accounts[0]!.id));
  assert.equal(accounts[0].role, "customer");
  const response = await sessionRoute(request("/api/session", cookie)),
    body = await response.json();
  assert.equal(body.account.balance, 0);
  assert.equal(body.account.summary.orders, 0);
  assert.equal(
    await prisma.rewardLedger.count({
      where: { customerId: body.account.id, kind: "opening" },
    }),
    1,
  );
  const denied = await adminRoute(request("/api/admin", cookie));
  assert.equal(denied.status, 403);
  const foreign = await accountRoute(request("/api/accounts/alex", cookie), {
    params: Promise.resolve({ id: "alex" }),
  });
  assert.equal(foreign.status, 404);
  await call("sign-out", {}, cookie);
  assert.equal(await sessionIdentity(headers), null);
});
test("email sign-in links existing records and retains merchant/admin assignments", async () => {
  for (const [email, id, role] of [
    ["alex@example.test", "alex", "customer"],
    ["merchant@example.test", "merchant-demo", "merchant"],
    ["admin@example.test", "admin-demo", "admin"],
  ]) {
    const before = (
      await pool.query(
        "SELECT COALESCE(SUM(amount),0)::text AS n FROM reward_ledger WHERE customer_id=$1",
        [id],
      )
    ).rows[0].n;
    const cookie = await login(email),
      identity = await sessionIdentity(new Headers({ cookie }));
    assert.equal(identity!.id, id);
    assert.equal(identity!.role, role);
    const after = (
      await pool.query(
        "SELECT COALESCE(SUM(amount),0)::text AS n FROM reward_ledger WHERE customer_id=$1",
        [id],
      )
    ).rows[0].n;
    assert.equal(after, before);
    if (role === "merchant") {
      const response = await reportRoute(
        request("/api/reports?kind=bills&merchant=sunday", cookie),
      );
      assert.equal(response.status, 200);
      assert(
        (await response.json()).rows.every(
          (b: { merchantId: string }) => b.merchantId === "merchant-1",
        ),
      );
    }
  }
});
test("expired sessions and local account hints cannot authenticate", async () => {
  const email = "expired." + randomUUID() + "@example.test",
    cookie = await login(email);
  const identity = await sessionIdentity(new Headers({ cookie }));
  assert(identity);
  await prisma.session.updateMany({
    where: { userId: identity.authUserId! },
    data: { expiresAt: new Date(Date.now() - 10000) },
  });
  assert.equal(await sessionIdentity(new Headers({ cookie })), null);
  const response = await adminRoute(
    new Request(base + "/api/admin", {
      headers: { "x-account-id": "admin-demo" },
    }),
  );
  assert.equal(response.status, 401);
});

test("profile email changes retain the linked identity and Prisma order reads enforce ownership", async () => {
  const { patchAccount, createBill, checkout, getPurchase } =
    await import("../lib/commerce");
  const email = "owner." + randomUUID() + "@example.test",
    cookie = await login(email);
  const identity = (await sessionIdentity(new Headers({ cookie })))!;
  const nextEmail = "renamed." + randomUUID() + "@example.test";
  await patchAccount(identity.id, { email: nextEmail, name: "Order Owner" });
  assert.equal(
    (await prisma.user.findUnique({ where: { id: identity.authUserId! } }))!
      .email,
    nextEmail,
  );
  const again = await login(nextEmail);
  assert.equal(
    (await sessionIdentity(new Headers({ cookie: again })))!.id,
    identity.id,
  );
  const bill = await createBill({
    customerId: identity.id,
    merchantId: "merchant-17",
    itemIndex: 0,
    quantity: 1,
    draftKey: randomUUID(),
  });
  const paid = await checkout({
    customerId: identity.id,
    billId: bill.id,
    rewards: 0,
    requestKey: randomUUID(),
    cardId: "everyday",
    simulateFailure: false,
  });
  const receipt = await getPurchase(paid.data.receipt!.id, identity.id);
  assert.equal(receipt.card, 1800);
  assert.equal(receipt.earned, 540);
  await assert.rejects(getPurchase(receipt.id, "alex"), {
    code: "ORDER_NOT_FOUND",
  });
  const { GET: order } = await import("../app/api/orders/[id]/route");
  const ok = await order(request("/api/orders/" + receipt.id, again), {
    params: Promise.resolve({ id: receipt.id }),
  });
  assert.equal(ok.status, 200);
  const alexCookie = await login("alex@example.test");
  const denied = await order(request("/api/orders/" + receipt.id, alexCookie), {
    params: Promise.resolve({ id: receipt.id }),
  });
  assert.equal(denied.status, 404);
});
