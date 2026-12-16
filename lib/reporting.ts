import { safeCents } from "./server-money";
import { z } from "zod";
import type { PoolClient } from "pg";
import { AppError } from "./http";
import { transaction } from "./commerce";
export type ReportKind =
  "payments" | "customers" | "merchants" | "attempts" | "ledger" | "bills";
const schema = z.object({
  kind: z
    .enum(["payments", "customers", "merchants", "attempts", "ledger", "bills"])
    .default("payments"),
  q: z.string().max(100).default(""),
  merchant: z.string().max(100).default(""),
  customer: z.string().max(100).default(""),
  status: z
    .enum(["", "paid", "pending", "draft", "cancelled", "declined"])
    .default(""),
  from: z
    .string()
    .regex(/^$|^\d{4}-\d{2}-\d{2}$/)
    .default(""),
  to: z
    .string()
    .regex(/^$|^\d{4}-\d{2}-\d{2}$/)
    .default(""),
  cursor: z.string().max(500).default(""),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type ReportFilters = z.infer<typeof schema>;
export function parseFilters(raw: Record<string, unknown>): ReportFilters {
  const parsed = schema.safeParse(raw);
  if (!parsed.success)
    throw new AppError(400, "INVALID_FILTER", "Invalid report filters.");
  for (const value of [parsed.data.from, parsed.data.to])
    if (
      value &&
      (!Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().slice(0, 10) !== value)
    )
      throw new AppError(400, "INVALID_FILTER", "Invalid date.");
  if (parsed.data.from && parsed.data.to && parsed.data.from > parsed.data.to)
    throw new AppError(
      400,
      "INVALID_FILTER",
      "Start date must precede end date.",
    );
  return parsed.data;
}
const sources: Record<
  ReportKind,
  {
    sql: string;
    time: string;
    id: string;
    search: string;
    merchant?: string;
    customer?: string;
    status?: string;
  }
> = {
  payments: {
    sql: `SELECT p.id,b.id AS "billId",b.customer_id AS "customerId",b.merchant_id AS "merchantId",b.merchant_name AS merchant,c.name AS customer,p.created_at AS date,b.item_name AS item,b.quantity,p.total,p.card,p.rewards,p.earned,p.card_label AS "cardLabel",b.currency FROM payments p JOIN bills b ON b.id=p.bill_id JOIN customers c ON c.id=b.customer_id`,
    time: "p.created_at",
    id: "p.id",
    search: "concat_ws(' ',p.id,b.id,c.name,b.merchant_name,b.item_name)",
    merchant: "b.merchant_id",
    customer: "b.customer_id",
    status: "'paid'",
  },
  bills: {
    sql: `SELECT b.id,b.customer_id AS "customerId",b.merchant_id AS "merchantId",b.merchant_id,b.merchant_name AS merchant,c.name AS customer,b.created_at AS date,b.item_name AS item,b.item_name,b.quantity,b.total,b.status,p.id AS payment_id,p.card,p.rewards,p.created_at AS paid_at FROM bills b JOIN customers c ON c.id=b.customer_id LEFT JOIN payments p ON p.bill_id=b.id`,
    time: "b.created_at",
    id: "b.id",
    search: "concat_ws(' ',b.id,c.name,b.merchant_name,b.item_name,p.id)",
    merchant: "b.merchant_id",
    customer: "b.customer_id",
    status: "b.status",
  },
  attempts: {
    sql: `SELECT a.id,a.bill_id AS "billId",a.created_at AS date,c.name AS customer,b.merchant_name AS merchant,b.total,a.outcome FROM payment_attempts a JOIN bills b ON b.id=a.bill_id JOIN customers c ON c.id=a.customer_id`,
    time: "a.created_at",
    id: "a.id",
    search: "concat_ws(' ',a.id,b.id,c.name,b.merchant_name,a.outcome)",
    merchant: "b.merchant_id",
    customer: "a.customer_id",
    status: "a.outcome",
  },
  ledger: {
    sql: `SELECT l.id::text AS id,l.created_at AS date,c.name AS customer,l.payment_id AS "paymentId",l.amount,l.kind FROM reward_ledger l JOIN customers c ON c.id=l.customer_id LEFT JOIN payments p ON p.id=l.payment_id LEFT JOIN bills b ON b.id=p.bill_id`,
    time: "l.created_at",
    id: "l.id",
    search: "concat_ws(' ',l.id,l.payment_id,c.name,l.kind)",
    merchant: "b.merchant_id",
    customer: "l.customer_id",
  },
  customers: {
    sql: `SELECT c.id,c.name,c.email,c.avatar,COALESCE((SELECT SUM(amount) FROM reward_ledger WHERE customer_id=c.id),0)::text AS balance,(SELECT COUNT(*)::int FROM payments p JOIN bills b ON b.id=p.bill_id WHERE b.customer_id=c.id) AS orders,COALESCE((SELECT SUM(p.total) FROM payments p JOIN bills b ON b.id=p.bill_id WHERE b.customer_id=c.id),0)::text AS spent FROM customers c`,
    time: "'2000-01-01'::timestamptz",
    id: "c.id",
    search: "concat_ws(' ',c.id,c.name,c.email)",
    customer: "c.id",
  },
  merchants: {
    sql: `SELECT m.id,m.name,m.category,(SELECT COUNT(*)::int FROM bills b JOIN payments p ON p.bill_id=b.id WHERE b.merchant_id=m.id) AS orders,COALESCE((SELECT SUM(p.total) FROM payments p JOIN bills b ON b.id=p.bill_id WHERE b.merchant_id=m.id),0)::text AS gross,(SELECT COUNT(*)::int FROM bills b WHERE b.merchant_id=m.id AND b.status='pending') AS pending FROM merchants m`,
    time: "'2000-01-01'::timestamptz",
    id: "m.id",
    search: "concat_ws(' ',m.id,m.name,m.category)",
    merchant: "m.id",
  },
};
export type ReportPage<T = Record<string, unknown>> = {
  rows: T[];
  nextCursor: string | null;
  total: number;
  asOf: string;
  filteredTotal: number;
};
export async function report(raw: Record<string, unknown>) {
  const f = parseFilters(raw);
  return transaction((c) => queryReport(c, f), true);
}
export async function queryReport(
  c: PoolClient,
  f: ReportFilters,
): Promise<ReportPage> {
  const source = sources[f.kind],
    params: unknown[] = [],
    where: string[] = [];
  const param = (v: unknown) => {
    params.push(v);
    return "$" + params.length;
  };
  if (f.q)
    where.push(
      "position(lower(" + param(f.q) + ") in lower(" + source.search + "))>0",
    );
  if (f.merchant && source.merchant)
    where.push(source.merchant + "=" + param(f.merchant));
  if (f.customer && source.customer)
    where.push(source.customer + "=" + param(f.customer));
  if (f.status && source.status)
    where.push(source.status + "=" + param(f.status));
  if (f.from) where.push(source.time + ">=" + param(f.from) + "::date");
  if (f.to)
    where.push(source.time + "<(" + param(f.to) + "::date+INTERVAL '1 day')");
  const condition = where.length ? " WHERE " + where.join(" AND ") : "";
  // Count and amount are computed before the cursor, so they describe the complete filter.
  const meta = (
    await c.query(
      "SELECT COUNT(*)::int AS total FROM (" +
        source.sql +
        condition +
        ") records",
      params,
    )
  ).rows[0];
  let filteredTotal = 0;
  if (f.kind === "payments" || f.kind === "bills")
    filteredTotal = safeCents(
      (
        await c.query(
          "SELECT COALESCE(SUM(total),0)::text AS amount FROM (" +
            source.sql +
            condition +
            ") records",
          params,
        )
      ).rows[0].amount,
    );
  if (f.cursor) {
    let cursor;
    try {
      cursor = JSON.parse(Buffer.from(f.cursor, "base64url").toString());
    } catch {
      throw new AppError(400, "INVALID_CURSOR", "Invalid page cursor.");
    }
    if (
      !Array.isArray(cursor) ||
      cursor.length !== 2 ||
      typeof cursor[0] !== "string" ||
      !Number.isFinite(Date.parse(cursor[0])) ||
      typeof cursor[1] !== "string" ||
      cursor[1].length > 100 ||
      (f.kind === "ledger" && !/^\d+$/.test(cursor[1]))
    )
      throw new AppError(400, "INVALID_CURSOR", "Invalid page cursor.");
    where.push(
      "(" +
        source.time +
        "," +
        source.id +
        ")<(" +
        param(cursor[0]) +
        "::timestamptz," +
        param(cursor[1]) +
        (f.kind === "ledger" ? "::bigint" : "::text") +
        ")",
    );
  }
  const rows = (
    await c.query(
      source.sql.replace(
        /^SELECT /,
        "SELECT " + source.time + '::text AS "_cursorTime",',
      ) +
        (where.length ? " WHERE " + where.join(" AND ") : "") +
        " ORDER BY " +
        source.time +
        " DESC," +
        source.id +
        " DESC LIMIT " +
        param(f.limit + 1),
      params,
    )
  ).rows;
  for (const row of rows) {
    if (f.kind === "customers") {
      row.balance = safeCents(row.balance);
      row.spent = safeCents(row.spent);
    }
    if (f.kind === "merchants") row.gross = safeCents(row.gross);
  }
  const more = rows.length > f.limit;
  rows.splice(f.limit);
  const last = rows[rows.length - 1];
  const nextCursor = more
    ? Buffer.from(JSON.stringify([last._cursorTime, last.id])).toString(
        "base64url",
      )
    : null;
  return {
    rows,
    nextCursor,
    total: meta.total,
    filteredTotal,
    asOf: new Date().toISOString(),
  };
}
