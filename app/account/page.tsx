"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Wordmark } from "@/components/ui/wordmark";
import { Button } from "@/components/ui/button";
import { AccountPanel } from "@/components/marketplace/account-panel";
import { Receipt } from "@/components/marketplace/purchase-flow";
import {
  accountBalance,
  readAccounts,
  mockSessionKey,
  type MockAccount,
  type Purchase,
} from "@/lib/mock-accounts";

export default function AccountPage() {
  const [account, setAccount] = useState<MockAccount | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<Purchase | null>(null);
  useEffect(() => {
    function sync() {
      try {
        const id = localStorage.getItem(mockSessionKey);
        setAccount(readAccounts().find((a) => a.id === id) ?? null);
        setError("");
      } catch {
        setError(
          "Your demo account could not be loaded. Check browser storage access and reload.",
        );
      }
      setReady(true);
    }
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function changeAccount(next: MockAccount | null) {
    if (next) localStorage.setItem(mockSessionKey, next.id);
    else localStorage.removeItem(mockSessionKey);
    setAccount(next);
  }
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
          <p role="alert">{error}</p>
        ) : (
          <AccountPanel
            key={account?.id ?? "guest"}
            page
            account={account}
            onChange={changeAccount}
            onClose={() => {}}
            onReceipt={setReceipt}
          />
        )}
        <p className="mt-5 flex items-center gap-2 text-sm text-muted">
          <ShieldCheck size={17} />
          Demo account · All payments and saved cards are simulated.
        </p>
      </main>
      {receipt && (
        <Receipt purchase={receipt} onClose={() => setReceipt(null)} />
      )}
    </div>
  );
}
