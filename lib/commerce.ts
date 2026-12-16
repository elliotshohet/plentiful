import { prisma } from "./prisma";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { init, pool } from "./db";
import { AppError, object, text } from "./http";
import { demoCards, type MockAccount, type Purchase } from "./contracts";
import { mockMerchants } from "./mock-catalog";
import { mockDecision, type DemoScenario } from "./mock-processor";
import { safeCents } from "./server-money";
import { log } from "./observability";
import { calculatePayment } from "./rewards";

export async function transaction<T>(
  action: (c: PoolClient) => Promise<T>,
  readOnly = false,
): Promise<T> {
  await init();
  const c = await pool.connect();
  try {
    await c.query(
      readOnly ? "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY" : "BEGIN",
    );
    const result = await action(c);
    await c.query("COMMIT");
    return result;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
export async function requireCustomer(c: PoolClient, id: string, lock = false) {
  const { rows } = await c.query(
    "SELECT * FROM customers WHERE id=$1" + (lock ? " FOR UPDATE" : ""),
    [id],
  );
  if (!rows[0])
    throw new AppError(404, "ACCOUNT_NOT_FOUND", "Demo account not found.");
  return rows[0];
}
export async function balance(c: PoolClient, id: string): Promise<number> {
  return safeCents(
    (
      await c.query(
        "SELECT COALESCE(SUM(amount),0) AS balance FROM reward_ledger WHERE customer_id=$1",
        [id],
      )
    ).rows[0].balance,
  );
}
const receiptSelect = `SELECT p.id,b.id AS "billId",m.id AS "merchantId",b.merchant_name AS merchant,
 p.created_at AS date,b.item_name AS item,b.quantity,b.total,p.card,p.rewards,p.earned,p.card_label AS "cardLabel",b.currency
 FROM payments p JOIN bills b ON b.id=p.bill_id JOIN merchants m ON m.id=b.merchant_id`;
export async function getAccount(id: string): Promise<MockAccount> {
  return transaction(async (c) => {
    const a = await requireCustomer(c, id);
    const purchases = (
      await c.query(
        receiptSelect +
          " WHERE b.customer_id=$1 ORDER BY p.created_at DESC,p.id DESC LIMIT 25",
        [id],
      )
    ).rows;
    const attempts = (
      await c.query(
        `SELECT a.id,a.bill_id AS "billId",b.merchant_name AS merchant,a.created_at AS date,b.total,a.outcome
     FROM payment_attempts a JOIN bills b ON b.id=a.bill_id JOIN merchants m ON m.id=b.merchant_id
     WHERE a.customer_id=$1 ORDER BY a.created_at DESC,a.id DESC LIMIT 25`,
        [id],
      )
    ).rows;
    const pendingBills = (
      await c.query(
        `SELECT b.id,b.customer_id AS "customerId",b.merchant_id AS "merchantId",b.merchant_name AS merchant,
      b.item_name AS item,b.quantity,b.total,b.status FROM bills b JOIN merchants m ON m.id=b.merchant_id
      WHERE b.customer_id=$1 AND b.status IN ('pending','draft') ORDER BY b.created_at DESC,b.id DESC LIMIT 25`,
        [id],
      )
    ).rows;
    const opening = safeCents(
      (
        await c.query(
          "SELECT COALESCE(SUM(amount),0) AS amount FROM reward_ledger WHERE customer_id=$1 AND kind='opening'",
          [id],
        )
      ).rows[0].amount,
    );
    const summary = (
      await c.query(
        "SELECT COALESCE(SUM(p.earned),0)::text AS earned,COALESCE(SUM(p.rewards),0)::text AS redeemed,COUNT(*)::int AS orders FROM payments p JOIN bills b ON b.id=p.bill_id WHERE b.customer_id=$1",
        [id],
      )
    ).rows[0];
    return {
      id: a.id,
      role: a.role,
      merchantId: a.merchant_id,
      name: a.name,
      email: a.email,
      avatar: a.avatar,
      balance: await balance(c, id),
      openingCredit: opening,
      summary: {
        earned: safeCents(summary.earned),
        redeemed: safeCents(summary.redeemed),
        orders: summary.orders,
      },
      cards: demoCards,
      defaultCard: a.default_card,
      preferences: a.preferences,
      purchases,
      pendingBills,
      attempts,
    };
  }, true);
}
export async function listAccounts() {
  await init();
  return (
    await pool.query(
      `SELECT id,name,email,avatar,role,merchant_id AS "merchantId" FROM customers ORDER BY id`,
    )
  ).rows;
}
export async function patchAccount(id: string, raw: unknown) {
  const data = object(raw);
  const allowed = ["name", "email", "avatar", "defaultCard", "preferences"];
  if (Object.keys(data).some((k) => !allowed.includes(k)))
    throw new AppError(
      400,
      "INVALID_REQUEST",
      "Only profile fields and preferences can be changed.",
    );
  await transaction(async (c) => {
    const a = await requireCustomer(c, id, true);
    const name = data.name === undefined ? a.name : text(data.name, "Name", 60);
    const email =
      data.email === undefined
        ? a.email
        : text(data.email, "Email", 150).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new AppError(400, "INVALID_REQUEST", "Enter a valid email.");
    const avatar =
      data.avatar === undefined ? a.avatar : text(data.avatar, "Avatar", 8);
    if (!["🌿", "🌊", "🌻", "🌙", "🍊"].includes(avatar))
      throw new AppError(400, "INVALID_REQUEST", "Choose a demo avatar.");
    const card =
      data.defaultCard === undefined
        ? a.default_card
        : text(data.defaultCard, "Card");
    if (!demoCards.some((v) => v.id === card))
      throw new AppError(400, "INVALID_REQUEST", "Choose a saved demo card.");
    const preferences = { ...a.preferences };
    if (data.preferences !== undefined) {
      const changes = object(data.preferences);
      for (const [key, value] of Object.entries(changes)) {
        if (
          !["autoCredit", "localUpdates"].includes(key) ||
          typeof value !== "boolean"
        )
          throw new AppError(400, "INVALID_REQUEST", "Invalid preference.");
        preferences[key] = value;
      }
    }
    // Keep email/name consistent with Better Auth in this same transaction.
    if (a.auth_user_id)
      await c.query(
        'UPDATE auth_user SET email=$2,name=$3,"updatedAt"=NOW() WHERE id=$1',
        [a.auth_user_id, email, name],
      );
    // Narrow column update cannot replace payments or ledger entries.
    await c.query(
      "UPDATE customers SET name=$2,email=$3,avatar=$4,default_card=$5,preferences=$6 WHERE id=$1",
      [id, name, email, avatar, card, preferences],
    );
  });
  return getAccount(id);
}
export async function createBill(raw: unknown) {
  const data = object(raw);
  const customerId = text(data.customerId, "Account");
  const merchantId = text(data.merchantId, "Merchant");
  const draftKey = text(data.draftKey, "Draft reference");
  if (
    !Number.isInteger(data.itemIndex) ||
    !Number.isInteger(data.quantity) ||
    Number(data.quantity) < 1 ||
    Number(data.quantity) > 5
  )
    throw new AppError(
      400,
      "INVALID_REQUEST",
      "Select a service and quantity from 1 to 5.",
    );
  const merchant = mockMerchants.find((m) => m.id === merchantId);
  const item = merchant?.items[Number(data.itemIndex)];
  if (!merchant || !item)
    throw new AppError(404, "OFFER_NOT_FOUND", "Offer not found.");
  return transaction(async (c) => {
    const identity = await requireCustomer(c, customerId, true);
    if (identity.role !== "customer")
      throw new AppError(
        403,
        "CUSTOMER_REQUIRED",
        "Use a customer demo account to make purchases.",
      );
    const existing = (
      await c.query("SELECT * FROM bills WHERE draft_key=$1", [draftKey])
    ).rows[0];
    if (existing) {
      if (
        existing.customer_id !== customerId ||
        existing.merchant_id !== merchantId ||
        existing.item_name !== item.name ||
        existing.quantity !== data.quantity
      )
        throw new AppError(
          409,
          "KEY_CONFLICT",
          "This draft reference belongs to a different bill.",
        );
      return existing;
    }
    const { rows } = await c.query(
      `INSERT INTO bills (id,customer_id,merchant_id,total,item_name,quantity,unit_price,draft_key,status,expires_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'draft',NOW()+INTERVAL '1 day') RETURNING *`,
      [
        randomUUID(),
        customerId,
        merchantId,
        item.cents * Number(data.quantity),
        item.name,
        data.quantity,
        item.cents,
        draftKey,
      ],
    );
    return rows[0];
  });
}
export type CheckoutResult = {
  receipt?: Purchase;
  error?: string;
  code?: string;
};
type FailureHook = (stage: "afterPayment") => Promise<void>;
export async function checkout(
  raw: unknown,
  failureHook?: FailureHook,
): Promise<{ status: number; data: CheckoutResult }> {
  const data = object(raw);
  const customerId = text(data.customerId, "Account");
  const billId = text(data.billId, "Bill");
  const requestKey = text(data.requestKey, "Payment reference");
  const cardId = text(data.cardId, "Card");
  if (
    !demoCards.some((c) => c.id === cardId) ||
    !Number.isSafeInteger(data.rewards) ||
    Number(data.rewards) < 0 ||
    typeof data.simulateFailure !== "boolean"
  )
    throw new AppError(400, "INVALID_REQUEST", "Invalid payment details.");
  const scenario: DemoScenario =
    data.scenario === undefined
      ? data.simulateFailure
        ? "declined"
        : "approved"
      : (data.scenario as DemoScenario);
  if (!["approved", "declined", "delayed", "lost-response"].includes(scenario))
    throw new AppError(400, "INVALID_REQUEST", "Invalid demo scenario.");
  const fingerprint = JSON.stringify({
    billId,
    rewards: data.rewards,
    cardId,
    simulateFailure: data.simulateFailure,
    scenario,
  });
  return transaction(async (c) => {
    const identity = await requireCustomer(c, customerId, true);
    if (identity.role !== "customer")
      throw new AppError(
        403,
        "CUSTOMER_REQUIRED",
        "Use a customer demo account to make purchases.",
      );
    const previous = (
      await c.query(
        "SELECT * FROM payment_attempts WHERE customer_id=$1 AND request_key=$2",
        [customerId, requestKey],
      )
    ).rows[0];
    if (previous) {
      if (previous.fingerprint !== fingerprint)
        throw new AppError(
          409,
          "KEY_CONFLICT",
          "A payment reference cannot be reused with different details.",
        );
      return {
        status: previous.outcome === "paid" ? 200 : 402,
        data: previous.response,
      };
    }
    const bill = (
      await c.query(
        "SELECT * FROM bills WHERE id=$1 AND customer_id=$2 FOR UPDATE",
        [billId, customerId],
      )
    ).rows[0];
    if (!bill)
      throw new AppError(
        404,
        "BILL_NOT_FOUND",
        "Bill not found for this account.",
      );
    if (bill.status === "paid") {
      const receipt = (
        await c.query(receiptSelect + " WHERE b.id=$1", [billId])
      ).rows[0];
      if (!receipt) throw new Error("Paid bill has no payment");
      return { status: 200, data: JSON.parse(JSON.stringify({ receipt })) };
    }
    if (["cancelled", "expired"].includes(bill.status))
      throw new AppError(
        409,
        "BILL_CLOSED",
        "This quote is no longer payable. Start a new bill.",
      );
    if (
      bill.status === "draft" &&
      new Date(bill.expires_at).getTime() < Date.now()
    ) {
      throw new AppError(
        409,
        "BILL_EXPIRED",
        "This quote has expired. Start a new bill.",
      );
    }
    let amounts;
    try {
      amounts = calculatePayment(
        bill.total,
        Number(data.rewards),
        await balance(c, customerId),
      );
    } catch {
      throw new AppError(
        409,
        "BALANCE_CHANGED",
        "Available credit changed. Review your bill and credit amount again.",
      );
    }
    const attemptId = randomUUID();
    if ((await mockDecision(amounts.card, scenario)) === "declined") {
      const response = {
        error:
          "Card declined. Your credit is unchanged. Choose Approve payment and retry.",
        code: "DECLINED",
      };
      await c.query(
        "INSERT INTO payment_attempts (id,customer_id,bill_id,request_key,fingerprint,outcome,response) VALUES ($1,$2,$3,$4,$5,'declined',$6)",
        [attemptId, customerId, billId, requestKey, fingerprint, response],
      );
      log("payment_declined", { billId, customerId, requestKey, attemptId });
      return { status: 402, data: response };
    }
    const card = demoCards.find((c) => c.id === cardId)!;
    const paymentId = randomUUID();
    await c.query(
      `INSERT INTO payments (id,bill_id,total,card,rewards,earned,card_label) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        paymentId,
        billId,
        bill.total,
        amounts.card,
        amounts.rewards,
        amounts.earned,
        card.label + " •••• " + card.last4,
      ],
    );
    await failureHook?.("afterPayment");
    if (amounts.rewards)
      await c.query(
        "INSERT INTO reward_ledger (customer_id,payment_id,amount,kind) VALUES ($1,$2,$3,'redeemed')",
        [customerId, paymentId, -amounts.rewards],
      );
    if (amounts.earned)
      await c.query(
        "INSERT INTO reward_ledger (customer_id,payment_id,amount,kind) VALUES ($1,$2,$3,'earned')",
        [customerId, paymentId, amounts.earned],
      );
    await c.query("UPDATE bills SET status='paid' WHERE id=$1", [billId]);
    const receipt = (
      await c.query(receiptSelect + " WHERE p.id=$1", [paymentId])
    ).rows[0];
    const response = { receipt };
    await c.query(
      "INSERT INTO payment_attempts (id,customer_id,bill_id,request_key,fingerprint,outcome,response) VALUES ($1,$2,$3,$4,$5,'paid',$6)",
      [attemptId, customerId, billId, requestKey, fingerprint, response],
    );
    log("payment_completed", { billId, customerId, requestKey, paymentId });
    // JSON serialization gives initial success and replay the same date representation.
    return { status: 200, data: JSON.parse(JSON.stringify(response)) };
  });
}
export async function merchantData() {
  return transaction(async (c) => {
    const merchants = (await c.query("SELECT * FROM merchants ORDER BY name"))
      .rows;
    const bills = (
      await c.query(`SELECT b.*,c.name AS customer,p.id AS payment_id,p.card,p.rewards,p.created_at AS paid_at
      FROM bills b JOIN customers c ON c.id=b.customer_id LEFT JOIN payments p ON p.bill_id=b.id ORDER BY b.created_at DESC`)
    ).rows;
    const reconciliation = (
      await c.query(
        "SELECT reference AS id,bill_id,kind FROM accounting_issues",
      )
    ).rows;
    const balances = (
      await c.query(
        "SELECT customer_id,SUM(amount) AS balance FROM reward_ledger GROUP BY customer_id HAVING SUM(amount)<0",
      )
    ).rows;
    return { merchants, bills, reconciliation, negativeBalances: balances };
  }, true);
}

export async function adminData(
  summaryOnly = false,
): Promise<import("./contracts").AdminData> {
  return transaction(async (c) => {
    const totals = (
      await c.query(`SELECT
      (SELECT COUNT(*)::int FROM payments) AS payments,
      (SELECT COUNT(*)::int FROM customers) AS customers,
      (SELECT COALESCE(SUM(total),0)::bigint FROM payments) AS gross,
      (SELECT COALESCE(SUM(card),0)::bigint FROM payments) AS card,
      (SELECT COALESCE(SUM(rewards),0)::bigint FROM payments) AS redeemed,
      (SELECT COALESCE(SUM(earned),0)::bigint FROM payments) AS earned,
      (SELECT COALESCE(SUM(amount),0)::bigint FROM reward_ledger) AS "outstandingCredit",
      (SELECT COUNT(*)::int FROM bills WHERE status='pending') AS "pendingBills",
      (SELECT COUNT(*)::int FROM payment_attempts WHERE outcome='declined') AS "declinedAttempts"`)
    ).rows[0];
    for (const key of Object.keys(totals)) totals[key] = safeCents(totals[key]);
    const customers = summaryOnly
      ? []
      : (
          await c.query(`SELECT c.id,c.name,c.email,c.avatar,
      COALESCE((SELECT SUM(amount) FROM reward_ledger WHERE customer_id=c.id),0)::text AS balance,
      (SELECT COUNT(*)::int FROM payments p JOIN bills b ON b.id=p.bill_id WHERE b.customer_id=c.id) AS orders,
      COALESCE((SELECT SUM(p.total) FROM payments p JOIN bills b ON b.id=p.bill_id WHERE b.customer_id=c.id),0)::text AS spent
      FROM customers c ORDER BY c.name,c.id`)
        ).rows;
    const merchants = summaryOnly
      ? []
      : (
          await c.query(`SELECT m.id,m.name,m.category,
      COUNT(p.id)::int AS orders,COALESCE(SUM(p.total),0)::text AS gross,
      COUNT(b.id) FILTER (WHERE b.status='pending')::int AS pending
      FROM merchants m LEFT JOIN bills b ON b.merchant_id=m.id LEFT JOIN payments p ON p.bill_id=b.id
      GROUP BY m.id ORDER BY m.name`)
        ).rows;
    for (const c of customers) {
      c.balance = safeCents(c.balance);
      c.spent = safeCents(c.spent);
    }
    for (const m of merchants) m.gross = safeCents(m.gross);
    const payments = (
      await c.query(`SELECT p.id,b.id AS "billId",m.id AS "merchantId",b.merchant_name AS merchant,
      c.id AS "customerId",c.name AS customer,p.created_at AS date,b.item_name AS item,b.quantity,
      p.total,p.card,p.rewards,p.earned,p.card_label AS "cardLabel"
      FROM payments p JOIN bills b ON b.id=p.bill_id JOIN merchants m ON m.id=b.merchant_id
      JOIN customers c ON c.id=b.customer_id ORDER BY p.created_at DESC,p.id LIMIT ${summaryOnly ? 5 : 500}`)
    ).rows;
    const attempts = summaryOnly
      ? []
      : (
          await c.query(`SELECT a.id,a.bill_id AS "billId",c.name AS customer,b.merchant_name AS merchant,
      a.created_at AS date,b.total,a.outcome FROM payment_attempts a JOIN bills b ON b.id=a.bill_id
      JOIN customers c ON c.id=a.customer_id JOIN merchants m ON m.id=b.merchant_id
      ORDER BY a.created_at DESC,a.id LIMIT 500`)
        ).rows;
    const ledger = summaryOnly
      ? []
      : (
          await c.query(`SELECT l.id::text,c.name AS customer,l.payment_id AS "paymentId",l.kind,l.amount,l.created_at AS date
      FROM reward_ledger l JOIN customers c ON c.id=l.customer_id ORDER BY l.created_at DESC,l.id DESC LIMIT 500`)
        ).rows;
    const invalidPayments = (
      await c.query(
        "SELECT reference AS id,bill_id,kind FROM accounting_issues",
      )
    ).rows;
    const negativeBalances = (
      await c.query(
        "SELECT customer_id,SUM(amount)::text AS balance FROM reward_ledger GROUP BY customer_id HAVING SUM(amount)<0",
      )
    ).rows;
    return {
      totals,
      customers,
      merchants,
      payments,
      attempts,
      ledger,
      issues: { invalidPayments, negativeBalances },
    };
  }, true);
}

export async function cancelDraft(customerId: string, billId: string) {
  return transaction(async (c) => {
    const identity = await requireCustomer(c, customerId, true);
    if (identity.role !== "customer")
      throw new AppError(
        403,
        "CUSTOMER_REQUIRED",
        "Use a customer demo account to make purchases.",
      );
    const bill = (
      await c.query(
        "SELECT * FROM bills WHERE id=$1 AND customer_id=$2 FOR UPDATE",
        [billId, customerId],
      )
    ).rows[0];
    if (!bill) throw new AppError(404, "BILL_NOT_FOUND", "Bill not found.");
    if (bill.status === "paid")
      throw new AppError(
        409,
        "ALREADY_PAID",
        "This bill is already paid. Open its receipt in Orders.",
      );
    if (bill.status === "pending")
      throw new AppError(
        409,
        "BILL_PAYABLE",
        "An existing merchant bill cannot be cancelled.",
      );
    if (bill.status === "draft")
      await c.query("UPDATE bills SET status='cancelled' WHERE id=$1", [
        billId,
      ]);
    return { ok: true };
  });
}

export async function getPurchase(
  paymentId: string,
  customerId: string,
): Promise<Purchase> {
  const p = await prisma.payment.findFirst({
    where: { id: paymentId, bill: { customerId } },
    include: { bill: true },
  });
  if (!p?.bill) throw new AppError(404, "ORDER_NOT_FOUND", "Order not found.");
  return {
    id: p.id,
    billId: p.bill.id,
    merchantId: p.bill.merchantId!,
    merchant: p.bill.merchantName,
    date: p.createdAt.toISOString(),
    item: p.bill.itemName,
    quantity: p.bill.quantity,
    total: p.total,
    card: p.card,
    rewards: p.rewards,
    earned: p.earned,
    cardLabel: p.cardLabel,
    currency: "USD",
  };
}
