"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Wordmark } from "@/components/ui/wordmark";
import { Button } from "@/components/ui/button";
import { AccountPanel } from "@/components/marketplace/account-panel";
import { Receipt, PurchaseFlow } from "@/components/marketplace/purchase-flow";
import {
  accountBalance,
  mockSessionKey,
  type Bill,
  type Purchase,
} from "@/lib/contracts";
import { useAccount } from "@/lib/use-account";

export default function AccountPage() {
  const { account, ready, error, changeAccount, refresh } = useAccount();
  const [receipt, setReceipt] = useState<Purchase | null>(null);
  const [activeBill, setActiveBill] = useState<Bill | null>(null);
  useEffect(() => {
    if (!account) return;
    try {
      const pending = JSON.parse(
        sessionStorage.getItem("plentiful-pending") ?? "null",
      );
      if (pending?.customerId === account.id && pending?.existingBill) {
        const bill = account.pendingBills.find(
          (b) => b.id === pending.existingBill.id,
        );
        const paid = account.purchases.find(
          (p) => p.billId === pending.existingBill.id,
        );
        if (paid) {
          setReceipt(paid);
          sessionStorage.removeItem("plentiful-pending");
        } else if (bill) setActiveBill(bill);
      }
    } catch {}
  }, [account?.id]);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="market-header">
        <Link href="/" aria-label="Plentiful home">
          <Wordmark className="w-[145px]" />
        </Link>
        <Button asChild className="border border-edge">
          <Link href="/">
            <ArrowLeft size={17} />
            Back to shopping
          </Link>
        </Button>
      </header>
      <main className="mx-auto max-w-5xl py-8">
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
        {!ready ? (
          <p role="status">Loading your account…</p>
        ) : error ? (
          <p role="alert">
            {error}
            <Button onClick={() => void refresh()}>Retry</Button>
          </p>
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
