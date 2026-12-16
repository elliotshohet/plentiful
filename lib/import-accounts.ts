import { createHash } from "node:crypto";
import { transaction } from "./commerce";
import { demoCards } from "./contracts";
import { AppError, object, text } from "./http";
import { mockMerchants } from "./mock-catalog";
import { calculatePayment } from "./rewards";

// Explicit migration of historical mock data, never used for new checkout prices.
export async function importBrowserAccounts(raw: unknown) {
  if (!Array.isArray(raw) || raw.length > 10 || !raw.length)
    throw new AppError(
      400,
      "INVALID_IMPORT",
      "Choose a valid browser account archive.",
    );
  return transaction(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(937242)");
    const imported: string[] = [];
    for (const value of raw) {
      const a = object(value);
      const source = text(a.id, "Source account", 60);
      const customerId = "browser-" + source;
      const existing = (
        await c.query("SELECT * FROM browser_imports WHERE source_id=$1", [
          source,
        ])
      ).rows[0];
      if (existing) {
        if (
          JSON.stringify(existing.original) !==
          JSON.stringify(JSON.parse(JSON.stringify(a)))
        ) {
          // JSONB normalizes key order. Compare structurally using PostgreSQL.
          const same = (
            await c.query(
              "SELECT original=$2::jsonb AS same FROM browser_imports WHERE source_id=$1",
              [source, a],
            )
          ).rows[0].same;
          if (!same)
            throw new AppError(
              409,
              "IMPORT_CONFLICT",
              "This browser account was already imported with different records. The original archive remains in browser storage.",
            );
        }
        imported.push(existing.customer_id);
        continue;
      }
      const name = text(a.name, "Name", 60);
      text(a.email, "Email", 150);
      if (
        !Number.isSafeInteger(a.openingCredit) ||
        Number(a.openingCredit) < 0 ||
        Number(a.openingCredit) > 1000000 ||
        !Array.isArray(a.purchases) ||
        a.purchases.length > 1000
      )
        throw new AppError(
          400,
          "INVALID_IMPORT",
          "Invalid opening credit or purchase history.",
        );
      const avatar = ["🌿", "🌊", "🌻", "🌙", "🍊"].includes(String(a.avatar))
        ? String(a.avatar)
        : "🌿";
      const emailTag = createHash("sha256")
        .update(source)
        .digest("hex")
        .slice(0, 12);
      await c.query(
        "INSERT INTO customers (id,name,email,avatar) VALUES ($1,$2,$3,$4)",
        [
          customerId,
          name + " (imported)",
          "browser-" + emailTag + "@example.test",
          avatar,
        ],
      );
      const preferences: Record<string, boolean> = {};
      if (a.preferences && typeof a.preferences === "object") {
        for (const key of ["autoCredit", "localUpdates"]) {
          const value = (a.preferences as Record<string, unknown>)[key];
          if (typeof value === "boolean") preferences[key] = value;
        }
      }
      const defaultCard = demoCards.some((card) => card.id === a.defaultCard)
        ? a.defaultCard
        : "everyday";
      await c.query(
        "UPDATE customers SET preferences=$2,default_card=$3 WHERE id=$1",
        [customerId, preferences, defaultCard],
      );
      await c.query(
        "INSERT INTO reward_ledger (customer_id,amount,kind) VALUES ($1,$2,'opening')",
        [customerId, a.openingCredit],
      );
      let available = Number(a.openingCredit);
      const purchases = [...a.purchases].sort((x, y) =>
        String(x.date).localeCompare(String(y.date)),
      );
      for (const rawPurchase of purchases) {
        const p = object(rawPurchase);
        const ref = text(p.id, "Purchase reference", 100);
        const merchant = mockMerchants.find((m) => m.name === p.merchant);
        if (
          !merchant ||
          !Number.isSafeInteger(p.quantity) ||
          Number(p.quantity) < 1 ||
          Number(p.quantity) > 5 ||
          !Number.isSafeInteger(p.total) ||
          Number(p.total) > 10000000
        )
          throw new AppError(
            400,
            "INVALID_IMPORT",
            "Unsupported historical merchant or purchase amount.",
          );
        const item = text(p.item, "Historical item", 150);
        if (
          !merchant.items.some((i) => i.name === item) ||
          !Number.isSafeInteger(p.rewards)
        )
          throw new AppError(
            400,
            "INVALID_IMPORT",
            "Invalid historical item or rewards.",
          );
        let amounts;
        try {
          amounts = calculatePayment(
            Number(p.total),
            Number(p.rewards),
            available,
          );
        } catch {
          throw new AppError(
            400,
            "INVALID_IMPORT",
            "Historical balance cannot be reconciled.",
          );
        }
        if (p.card !== amounts.card || p.earned !== amounts.earned)
          throw new AppError(
            400,
            "INVALID_IMPORT",
            "Historical payment does not reconcile.",
          );
        const date = new Date(String(p.date));
        if (!Number.isFinite(date.getTime()))
          throw new AppError(400, "INVALID_IMPORT", "Invalid historical date.");
        const id = customerId + "-" + ref;
        await c.query(
          "INSERT INTO bills (id,customer_id,merchant_id,total,status,item_name,quantity,created_at) VALUES ($1,$2,$3,$4,'paid',$5,$6,$7)",
          [id, customerId, merchant.id, p.total, item, p.quantity, date],
        );
        await c.query(
          "INSERT INTO payments (id,bill_id,total,card,rewards,earned,card_label,created_at) VALUES ($1,$1,$2,$3,$4,$5,$6,$7)",
          [
            id,
            p.total,
            amounts.card,
            amounts.rewards,
            amounts.earned,
            text(p.cardLabel, "Card label", 150),
            date,
          ],
        );
        if (amounts.rewards)
          await c.query(
            "INSERT INTO reward_ledger (customer_id,payment_id,amount,kind,created_at) VALUES ($1,$2,$3,'redeemed',$4)",
            [customerId, id, -amounts.rewards, date],
          );
        if (amounts.earned)
          await c.query(
            "INSERT INTO reward_ledger (customer_id,payment_id,amount,kind,created_at) VALUES ($1,$2,$3,'earned',$4)",
            [customerId, id, amounts.earned, date],
          );
        available += amounts.earned - amounts.rewards;
      }
      await c.query(
        "INSERT INTO browser_imports (source_id,customer_id,original) VALUES ($1,$2,$3)",
        [source, customerId, a],
      );
      imported.push(customerId);
    }
    return { imported };
  });
}
