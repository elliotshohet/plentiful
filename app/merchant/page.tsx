"use client";
import { WorkspaceGate } from "@/components/ui/workspace-gate";
import { useAccount } from "@/lib/use-account";
import { SiteHeader } from "@/components/ui/site-header";
import { RecordBrowser } from "@/components/ui/record-browser";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { field, money } from "@/lib/format";
type Merchant = { id: string; name: string };
type Bill = {
  id: string;
  customer: string;
  total: number;
  status: string;
  item: string;
  quantity: number;
  payment_id: string;
  card: number;
  rewards: number;
  paid_at: string;
};
function MerchantPageContent() {
  const { account } = useAccount();
  const merchant = account!.merchantId!;
  const [choices, setChoices] = useState<Merchant[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    api<{ rows: Merchant[] }>("/api/reports?kind=merchants&limit=100")
      .then((d) => setChoices(d.rows))
      .catch((e) => setError(e.message));
  }, []);
  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-5xl px-4 py-8 sm:px-8"
      >
        <h1 className="text-3xl font-semibold">Merchant payments</h1>
        <p className="my-3 text-muted">
          Review bills and funding from the same records your customers see.
          Your store only · Refresh for newer activity.
        </p>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <label className="mb-5 grid max-w-md gap-2">
          Merchant
          <NativeSelect
            aria-label="Merchant"
            className={field}
            value={merchant}
            disabled
          >
            {choices
              .filter((m) => m.id === merchant)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </NativeSelect>
        </label>
        <RecordBrowser<Bill>
          key={merchant}
          kind="bills"
          title="Merchant bills"
          merchant={merchant}
          render={(b) => (
            <article
              key={b.id}
              className="rounded-xl border border-edge bg-surface p-4"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <h2 className="font-semibold">
                  {b.customer} · {b.quantity} × {b.item}
                </h2>
                <span>
                  {b.status === "paid"
                    ? "Paid"
                    : b.status === "pending"
                      ? "Awaiting payment"
                      : b.status === "draft"
                        ? "Draft quote"
                        : b.status}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-sm">
                <span>Total {money(b.total)}</span>
                <span>Card {b.status === "paid" ? money(b.card) : "—"}</span>
                <span>
                  Credit {b.status === "paid" ? money(b.rewards) : "—"}
                </span>
                {b.paid_at && (
                  <span>{new Date(b.paid_at).toLocaleString()}</span>
                )}
              </div>
              <details>
                <summary>Bill and payment references</summary>
                <p className="break-all text-sm">
                  Bill {b.id}
                  <br />
                  Payment {b.payment_id ?? "Pending"}
                </p>
              </details>
            </article>
          )}
        />
      </main>
    </div>
  );
}

export default function MerchantPage() {
  return (
    <WorkspaceGate role="merchant">
      <MerchantPageContent />
    </WorkspaceGate>
  );
}
