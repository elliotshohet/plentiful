"use client";

import { SiteHeader } from "@/components/ui/site-header";
import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccountPanel } from "@/components/marketplace/account-panel";
import { Receipt, PurchaseFlow } from "@/components/marketplace/purchase-flow";
import {
  accountBalance,
  mockSessionKey,
  type Bill,
  type Purchase,
} from "@/lib/contracts";
import { loadIntent } from "@/lib/checkout-intent";
import { useAccount, markAccountStale } from "@/lib/use-account";
import { api } from "@/lib/api-client";
import { useQueryState } from "@/lib/use-query-state";
import type { MockAccount } from "@/lib/contracts";

export default function AccountPage() {
  const { account, ready, error, changeAccount, refresh } = useAccount();
  const [persona] = useQueryState("persona", "", [
    "alex",
    "jordan",
    "newcomer",
  ]);
  useEffect(() => {
    if (!persona) return;
    let active = true;
    void api<MockAccount>("/api/accounts/" + persona)
      .then((next) => {
        if (active) changeAccount(next);
      })
      .catch((error) => {
        if (active)
          markAccountStale("Could not select demo account: " + error.message);
      });
    return () => {
      active = false;
    };
  }, [persona]);
  const [receipt, setReceipt] = useState<Purchase | null>(null);
  const [activeBill, setActiveBill] = useState<Bill | null>(null);
  useEffect(() => {
    if (!account) return;
    try {
      const pending = loadIntent();
      if (pending?.customerId === account.id && pending?.billId) {
        const bill = account.pendingBills.find((b) => b.id === pending.billId);
        const paid = account.purchases.find((p) => p.billId === pending.billId);
        if (paid) {
          setReceipt(paid);
          sessionStorage.removeItem("plentiful-pending");
        } else if (bill) setActiveBill(bill);
      }
    } catch {}
  }, [account?.id]);

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-5xl py-8">
        {account && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-tint p-5">
            <div className="flex items-center gap-3">
              <span className="text-4xl" aria-hidden="true">
                {account.avatar}
              </span>
              <div>
                <p className="text-xl font-semibold">{account.name}</p>
                <p className="break-all text-sm text-muted">{account.email}</p>
              </div>
            </div>
            <div>
              <p className="text-sm text-muted">Available reward credit</p>
              <strong className="text-2xl">
                {(accountBalance(account) / 100).toLocaleString("en-US", {
                  style: "currency",
                  currency: "USD",
                })}
              </strong>
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="my-4 text-danger">
            {error}
            <Button onClick={() => void refresh()}>Retry account load</Button>
          </p>
        )}
        {!ready ? (
          <p role="status">Loading your account…</p>
        ) : (
          <AccountPanel
            key={account?.id ?? "guest"}
            page
            account={account}
            onChange={changeAccount}
            onClose={() => {}}
            onReceipt={setReceipt}
            onBill={setActiveBill}
          />
        )}
        <p className="mt-5 flex items-center gap-2 text-sm text-muted">
          <ShieldCheck size={17} />
          Demo account · All payments and saved cards are simulated.
        </p>
      </main>
      {activeBill && account && (
        <PurchaseFlow
          key={activeBill.id}
          existingBill={activeBill}
          merchant={{
            id: activeBill.merchantId,
            name: activeBill.merchant,
            category: "Existing bill",
            items: [
              {
                name: activeBill.item,
                cents: activeBill.total / activeBill.quantity,
              },
            ],
          }}
          account={account}
          onAccount={(next) => {
            if (localStorage.getItem(mockSessionKey) === next.id)
              changeAccount(next);
          }}
          onClose={() => setActiveBill(null)}
          onComplete={(p) => {
            setActiveBill(null);
            setReceipt(p);
          }}
        />
      )}
      {receipt && (
        <Receipt purchase={receipt} onClose={() => setReceipt(null)} />
      )}
    </div>
  );
}
