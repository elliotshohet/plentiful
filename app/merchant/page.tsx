"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Clock, RefreshCw } from "lucide-react";
import { Wordmark } from "@/components/ui/wordmark";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { api } from "@/lib/api-client";
import { money, field } from "@/lib/format";
type Data = {
  merchants: { id: string; name: string }[];
  bills: {
    id: string;
    merchant_id: string;
    customer: string;
    total: number;
    status: string;
    item_name: string;
    quantity: number;
    payment_id: string;
    card: number;
    rewards: number;
    paid_at: string;
  }[];
  reconciliation: unknown[];
  negativeBalances: unknown[];
};
export default function Merchant() {
  const [data, setData] = useState<Data | null>(null),
    [merchant, setMerchant] = useState("merchant-17"),
    [error, setError] = useState("");
  async function refresh() {
    try {
      setData(await api<Data>("/api/merchants"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, []);
  const bills = data?.bills.filter((b) => b.merchant_id === merchant) ?? [];
  return (
    <div className="min-h-screen bg-canvas">
      <header className="market-header">
        <Link href="/">
          <Wordmark className="w-[145px]" />
        </Link>
        <Button asChild>
          <Link href="/">
            <ArrowLeft size={17} />
            Shopping
          </Link>
        </Button>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
        <div className="mb-6 flex flex-wrap justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">Merchant payments</h1>
            <p className="text-sm text-muted">
              The same bills and payments your customers see. Refreshes every 5
              seconds.
            </p>
          </div>
          <Button className="border border-edge" onClick={() => void refresh()}>
            <RefreshCw size={16} />
            Refresh
          </Button>
        </div>
        {error && (
          <p role="alert" className="mb-4 text-danger">
            {error}
          </p>
        )}
        {!data ? (
          <p role="status">Loading payments…</p>
        ) : (
          <>
            <label className="grid max-w-md gap-2">
              Merchant
              <NativeSelect
                aria-label="Merchant"
                className={field}
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
              >
                {data.merchants.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <p className="my-4 text-sm">
              {bills.filter((b) => b.status === "paid").length} paid ·{" "}
              {bills.filter((b) => b.status === "pending").length} awaiting
              payment
            </p>
            <div className="grid gap-3">
              {bills.map((b) => (
                <article
                  key={b.id}
                  className="rounded-xl border border-edge bg-surface p-4"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <h2 className="font-semibold">
                      {b.customer} · {b.quantity} × {b.item_name}
                    </h2>
                    <span className="flex items-center gap-1 text-accent">
                      {b.status === "paid" ? (
                        <Check size={16} />
                      ) : (
                        <Clock size={16} />
                      )}{" "}
                      {b.status === "paid" ? "Paid" : "Awaiting payment"}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-4 text-sm">
                    <span>Total {money(b.total)}</span>
                    <span>
                      Card {b.status === "paid" ? money(b.card) : "—"}
                    </span>
                    <span>
                      Credit {b.status === "paid" ? money(b.rewards) : "—"}
                    </span>
                    {b.paid_at && (
                      <span>{new Date(b.paid_at).toLocaleString()}</span>
                    )}
                  </div>
                  <details className="mt-2 text-xs">
                    <summary>Bill and payment references</summary>
                    <p className="break-all">
                      Bill {b.id}
                      <br />
                      Payment {b.payment_id ?? "Pending"}
                    </p>
                  </details>
                </article>
              ))}
            </div>
            {!bills.length && (
              <p className="rounded-xl bg-surface p-6">
                No bills for this merchant yet. Make a demo purchase from the
                marketplace.
              </p>
            )}
            <p role="status" className="mt-6 text-sm">
              {data.reconciliation.length === 0 &&
              data.negativeBalances.length === 0
                ? "All payment funding, reward ledger entries, and balances reconcile."
                : "Accounting needs attention. Inspect the reconciliation query."}
            </p>
          </>
        )}
      </main>
    </div>
  );
}
