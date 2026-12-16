"use client";
import { WorkspaceGate } from "@/components/ui/workspace-gate";

import { SiteHeader } from "@/components/ui/site-header";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
import { useAccount } from "@/lib/use-account";

function AccountPageContent() {
  const { account, ready, error, changeAccount, refresh } = useAccount();
  const router = useRouter();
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
            <div className="flex min-w-0 items-center gap-3">
              <span className="text-4xl" aria-hidden="true">
                {account.avatar}
              </span>
              <div className="min-w-0">
                <p className="break-words text-xl font-semibold">
                  {account.name}
                </p>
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
            onChange={async (next) => {
              await changeAccount(next);
              const target = new URLSearchParams(location.search).get("next");
              if (
                next?.role === "customer" &&
                target &&
                /^\/orders(?:\/[^/?#]+)?$/.test(target)
              )
                router.push(target);
            }}
            onClose={() => {}}
            onReceipt={setReceipt}
            onBill={setActiveBill}
          />
        )}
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
            router.push("/orders/" + p.id);
          }}
        />
      )}
      {receipt && (
        <Receipt purchase={receipt} onClose={() => setReceipt(null)} />
      )}
    </div>
  );
}

export default function AccountPage() {
  return (
    <WorkspaceGate role="customer">
      <AccountPageContent />
    </WorkspaceGate>
  );
}
