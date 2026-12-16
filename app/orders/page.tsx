"use client";
import Link from "next/link";
import { ReceiptText, ArrowUpRight } from "lucide-react";
import { WorkspaceGate } from "@/components/ui/workspace-gate";
import { SiteHeader } from "@/components/ui/site-header";
import { RecordBrowser } from "@/components/ui/record-browser";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { Purchase } from "@/lib/contracts";
import { useAccount } from "@/lib/use-account";
import { money } from "@/lib/format";
function Orders() {
  const { account } = useAccount();
  return (
    <>
      <SiteHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-4xl px-4 py-10 sm:px-8"
      >
        <div className="mb-8 flex flex-wrap justify-between gap-4">
          <div>
            <p className="market-kicker">YOUR PLENTIFUL</p>
            <h1 className="mt-2 text-3xl font-semibold">Your orders</h1>
            <p className="mt-2 text-muted">
              Every local visit, payment, and reward in one place.
            </p>
          </div>
          <Button asChild className="self-start border border-edge">
            <Link href="/">
              Explore stores <ArrowUpRight size={16} />
            </Link>
          </Button>
        </div>
        <RecordBrowser<Purchase>
          customer={account!.id}
          showScopes={false}
          kind="payments"
          title="Orders"
          render={(p) => (
            <Card key={p.id} className="border border-edge bg-surface p-5">
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">{p.merchant}</h2>
                  <p className="mt-1 text-sm text-muted">
                    {p.quantity} × {p.item}
                  </p>
                </div>
                <strong>{money(p.total)}</strong>
              </div>
              <div className="my-4 flex flex-wrap gap-3 text-sm">
                <span>Card {money(p.card)}</span>
                <span>Credit used {money(p.rewards)}</span>
                <span className="text-accent">Earned {money(p.earned)}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-muted">
                  {new Date(p.date).toLocaleDateString()}
                </span>
                <Button asChild className="border border-edge">
                  <Link href={"/orders/" + p.id}>
                    <ReceiptText size={16} />
                    View order
                  </Link>
                </Button>
              </div>
            </Card>
          )}
        />
      </main>
    </>
  );
}
export default function Page() {
  return (
    <WorkspaceGate role="customer">
      <Orders />
    </WorkspaceGate>
  );
}
