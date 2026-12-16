"use client";
import { SiteHeader } from "@/components/ui/site-header";
import { RecordBrowser } from "@/components/ui/record-browser";
import { useQueryState } from "@/lib/use-query-state";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  ReceiptText,
  Users,
  Store,
  ShieldCheck,
  RefreshCw,
  CreditCard,
  Gift,
  Wallet,
  Clock,
  CircleAlert,
  ArrowUpRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Receipt } from "@/components/marketplace/purchase-flow";
import { api } from "@/lib/api-client";
import { money } from "@/lib/format";
import type { AdminData, Purchase } from "@/lib/contracts";

const tabs = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Payments", icon: ReceiptText },
  { name: "Customers", icon: Users },
  { name: "Merchants", icon: Store },
  { name: "Audit", icon: ShieldCheck },
] as const;
type Tab = (typeof tabs)[number]["name"];
const stamp = (date: string) => new Date(date).toLocaleString();
const panel = "border border-edge bg-surface p-5";
export default function Admin() {
  const [data, setData] = useState<AdminData | null>(null);
  const [tab, setTab] = useQueryState(
    "section",
    "Overview",
    tabs.map((t) => t.name),
  );
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [updated, setUpdated] = useState("");
  const [receipt, setReceipt] = useState<Purchase | null>(null);
  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      setData(await api<AdminData>("/api/admin"));
      setUpdated(new Date().toLocaleTimeString());
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const issueCount = data
    ? data.issues.invalidPayments.length + data.issues.negativeBalances.length
    : 0;
  function navigate(next: Tab) {
    setTab(next);
  }
  function paymentCard(p: AdminData["payments"][number]) {
    return (
      <Card key={p.id} className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold">{p.merchant}</h3>
            <p className="text-sm text-muted">
              {p.customer} · {p.quantity} × {p.item}
            </p>
          </div>
          <strong>{money(p.total)}</strong>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <span>Card {money(p.card)}</span>
          <span>Credit used {money(p.rewards)}</span>
          <span className="text-accent">Earned {money(p.earned)}</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted">{stamp(p.date)}</p>
          <Button className="border border-edge" onClick={() => setReceipt(p)}>
            View receipt
            <ArrowUpRight size={15} />
          </Button>
        </div>
        <details className="mt-1 text-xs">
          <summary>Payment and bill references</summary>
          <p className="break-all">
            Payment {p.id}
            <br />
            Bill {p.billId}
          </p>
        </details>
      </Card>
    );
  }
  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-7xl px-4 py-8 sm:px-8"
      >
        {typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("scenario") ===
            "attention" && (
            <aside
              role="status"
              className="mb-4 rounded-lg border border-amber-700 bg-amber-50 p-4 text-amber-950"
            >
              Synthetic attention example. A ledger mismatch would link to
              supporting bill/payment references here. Live reconciliation below
              is unchanged.
            </aside>
          )}
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="market-kicker">PLENTIFUL OPERATIONS</p>
            <h1 className="text-3xl font-semibold">Admin dashboard</h1>
            <p className="mt-2 text-sm text-muted">
              Demo workspace · Marketplace activity and accounting oversight
            </p>
          </div>
          <Button
            disabled={busy}
            className="border border-edge bg-surface"
            onClick={() => void refresh()}
          >
            <RefreshCw size={17} className={busy ? "spin" : ""} />
            {busy ? "Refreshing…" : "Refresh data"}
          </Button>
        </div>
        <p className="mb-5 rounded-lg border border-edge bg-tint p-3 text-sm">
          Mock admin access. This dashboard displays fictional accounts and
          simulated payments from PostgreSQL.
        </p>
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-danger"
          >
            {error} Your last loaded data may be out of date.
          </p>
        )}
        <nav aria-label="Admin sections" className="mb-6 flex flex-wrap gap-2">
          {tabs.map(({ name, icon: Icon }) => (
            <Button
              key={name}
              aria-current={tab === name ? "page" : undefined}
              className={
                tab === name ? "category-pill active" : "category-pill"
              }
              onClick={() => navigate(name)}
            >
              <Icon size={17} />
              {name}
            </Button>
          ))}
        </nav>
        {!data ? (
          <p role="status">
            {error
              ? "Use Refresh data to retry."
              : "Loading marketplace records…"}
          </p>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">{tab}</h2>
                <p className="text-xs text-muted">
                  Updated {updated} · All-time totals. Activity lists are
                  searchable and paginated.
                </p>
              </div>
            </div>
            {tab === "Overview" && (
              <section className="view-enter grid gap-5">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    {
                      label: "Total paid",
                      value: money(data.totals.gross),
                      detail: data.totals.payments + " successful payments",
                      icon: CreditCard,
                    },
                    {
                      label: "Card funded",
                      value: money(data.totals.card),
                      detail: "Simulated saved cards",
                      icon: CreditCard,
                    },
                    {
                      label: "Credit redeemed",
                      value: money(data.totals.redeemed),
                      detail: "Applied to paid bills",
                      icon: Gift,
                    },
                    {
                      label: "Available reward credit",
                      value: money(data.totals.outstandingCredit),
                      detail: "Across " + data.totals.customers + " customers",
                      icon: Wallet,
                    },
                  ].map(({ label, value, detail, icon: Icon }) => (
                    <Card key={label} className={panel}>
                      <div className="flex items-center justify-between text-sm text-muted">
                        <span>{label}</span>
                        <Icon size={18} />
                      </div>
                      <strong className="my-3 block text-3xl">{value}</strong>
                      <p className="text-xs text-muted">{detail}</p>
                    </Card>
                  ))}
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    {
                      label: "Credit earned",
                      value: money(data.totals.earned),
                      icon: Gift,
                    },
                    {
                      label: "Unpaid bills",
                      value: data.totals.pendingBills,
                      icon: Clock,
                    },
                    {
                      label: "Declined attempts",
                      value: data.totals.declinedAttempts,
                      icon: CircleAlert,
                    },
                  ].map(({ label, value, icon: Icon }) => (
                    <Card key={label} className={panel}>
                      <Icon size={18} className="mb-2 text-accent" />
                      <p className="text-sm text-muted">{label}</p>
                      <strong className="text-2xl">{value}</strong>
                    </Card>
                  ))}
                </div>
                <Card className={panel}>
                  <div className="flex items-center gap-2">
                    <ShieldCheck
                      className={issueCount ? "text-danger" : "text-accent"}
                      size={22}
                    />
                    <h3 className="font-semibold">
                      {issueCount
                        ? issueCount + " accounting issues"
                        : "Financial records reconcile"}
                    </h3>
                  </div>
                  <p className="my-2 text-sm text-muted">
                    Funding splits, earned and redeemed ledger entries, paid
                    bill status, and nonnegative balances.
                  </p>
                  <Button
                    className="border border-edge"
                    onClick={() => navigate("Audit")}
                  >
                    Inspect audit records
                    <ArrowUpRight size={15} />
                  </Button>
                </Card>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-semibold">Recent payments</h3>
                  <Button onClick={() => navigate("Payments")}>
                    All payments
                    <ArrowUpRight size={15} />
                  </Button>
                </div>
                {data.payments.length ? (
                  data.payments.slice(0, 5).map(paymentCard)
                ) : (
                  <Empty text="No successful payments yet." />
                )}
              </section>
            )}
            {tab === "Payments" && (
              <RecordBrowser<AdminData["payments"][number]>
                kind="payments"
                title="Payments"
                render={paymentCard}
              />
            )}
            {tab === "Customers" && (
              <RecordBrowser<AdminData["customers"][number]>
                kind="customers"
                title="Customers"
                render={(c) => (
                  <Card key={c.id} className={panel}>
                    <h3 className="font-semibold">
                      {c.avatar} {c.name}
                    </h3>
                    <p className="break-all text-sm text-muted">{c.email}</p>
                    <p className="my-2">
                      {money(c.balance)} credit · {c.orders} orders ·{" "}
                      {money(c.spent)} total paid
                    </p>
                    <Button asChild>
                      <Link
                        href={
                          "/admin?section=Payments&customer=" +
                          encodeURIComponent(c.id)
                        }
                      >
                        View orders
                      </Link>
                    </Button>
                  </Card>
                )}
              />
            )}
            {tab === "Merchants" && (
              <RecordBrowser<AdminData["merchants"][number]>
                kind="merchants"
                title="Merchants"
                render={(m) => (
                  <Card key={m.id} className={panel}>
                    <h3 className="font-semibold">{m.name}</h3>
                    <p>{m.category}</p>
                    <p className="my-2">
                      {m.orders} paid · {money(m.gross)} total · {m.pending}{" "}
                      unpaid bills
                    </p>
                    <Button asChild>
                      <Link
                        href={
                          "/admin?section=Payments&merchant=" +
                          encodeURIComponent(m.id)
                        }
                      >
                        View payments
                      </Link>
                    </Button>
                  </Card>
                )}
              />
            )}
            {tab === "Audit" && (
              <section className="view-enter grid gap-5">
                <Card className={panel}>
                  <h3 className="flex items-center gap-2 font-semibold">
                    <ShieldCheck size={20} />
                    {issueCount ? "Accounting issues" : "Reconciliation passed"}
                  </h3>
                  {data.issues.invalidPayments.map((p) => (
                    <p
                      key={p.id}
                      className="mt-2 break-all text-sm text-danger"
                    >
                      Payment {p.id} · Bill {p.bill_id}
                    </p>
                  ))}
                  {data.issues.negativeBalances.map((b) => (
                    <p key={b.customer_id} className="mt-2 text-sm text-danger">
                      Account {b.customer_id} · Balance{" "}
                      {money(Number(b.balance))}
                    </p>
                  ))}
                  {!issueCount && (
                    <p className="mt-2 text-sm text-muted">
                      Every payment matches its bill and reward entries.
                      Customer balances are nonnegative.
                    </p>
                  )}
                </Card>
                <details open>
                  <summary>Payment attempts</summary>
                  <RecordBrowser<AdminData["attempts"][number]>
                    kind="attempts"
                    title="Attempts"
                    render={(a) => (
                      <Card key={a.id} className={panel}>
                        <h3>
                          {a.merchant} · {a.customer}
                        </h3>
                        <p>
                          {a.outcome} · {money(a.total)}
                        </p>
                        <p className="break-all text-sm">
                          Attempt {a.id}
                          <br />
                          Bill {a.billId}
                        </p>
                      </Card>
                    )}
                  />
                </details>
                <details>
                  <summary>Reward ledger</summary>
                  <RecordBrowser<AdminData["ledger"][number]>
                    kind="ledger"
                    title="Ledger"
                    render={(l) => (
                      <Card key={l.id} className={panel}>
                        <h3>
                          {l.customer} · {l.kind} · {money(l.amount)}
                        </h3>
                        <p className="break-all text-sm">
                          Entry {l.id} · Payment{" "}
                          {l.paymentId ?? "Opening credit"}
                        </p>
                      </Card>
                    )}
                  />
                </details>
              </section>
            )}
          </>
        )}
      </main>
      {receipt && (
        <Receipt purchase={receipt} onClose={() => setReceipt(null)} />
      )}
    </div>
  );
}
function Empty({ text }: { text: string }) {
  return (
    <Card className={panel}>
      <p className="text-sm text-muted">{text}</p>
    </Card>
  );
}
