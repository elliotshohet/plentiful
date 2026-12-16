"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { WorkspaceGate } from "@/components/ui/workspace-gate";
import { SiteHeader } from "@/components/ui/site-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ReceiptDetails } from "@/components/marketplace/purchase-flow";
import { useAccount } from "@/lib/use-account";
import { api } from "@/lib/api-client";
import type { Purchase } from "@/lib/contracts";
function Order() {
  const { error: accountError, refresh } = useAccount();
  const { id } = useParams<{ id: string }>(),
    [purchase, setPurchase] = useState<Purchase | null>(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setPurchase(null);
    void api<Purchase>("/api/orders/" + encodeURIComponent(id), {
      signal: controller.signal,
    })
      .then(setPurchase)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [id, revision]);
  return (
    <>
      <SiteHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-2xl px-4 py-8 sm:px-8"
      >
        <Button asChild className="mb-6">
          <Link href="/orders">
            <ArrowLeft size={16} />
            All orders
          </Link>
        </Button>
        {accountError && (
          <p role="alert" className="mb-4 text-danger">
            {accountError}
            <Button onClick={() => void refresh()}>Retry wallet refresh</Button>
          </p>
        )}
        {error ? (
          <Card className="border border-edge bg-surface p-6">
            <h1 className="text-2xl font-semibold">Order unavailable</h1>
            <p role="alert" className="my-4 text-danger">
              {error}
            </p>
            <Button onClick={() => setRevision((x) => x + 1)}>Retry</Button>
          </Card>
        ) : !purchase ? (
          <>
            <h1 className="text-2xl font-semibold">Your order</h1>
            <p role="status" className="mt-3">
              Loading order details…
            </p>
          </>
        ) : (
          <Card className="border border-edge bg-surface p-6 sm:p-8">
            <p className="market-kicker">THANK YOU FOR SHOPPING LOCAL</p>
            <h1 className="mb-6 mt-2 text-3xl font-semibold">
              Order confirmed
            </h1>
            <ReceiptDetails purchase={purchase} />
            <p className="mt-4 text-sm text-muted">
              No real money was transferred.
            </p>
            <Button asChild className="market-primary mt-6 w-full">
              <Link href="/">
                Continue shopping <ArrowUpRight size={16} />
              </Link>
            </Button>
          </Card>
        )}
      </main>
    </>
  );
}
export default function Page() {
  return (
    <WorkspaceGate role="customer">
      <Order />
    </WorkspaceGate>
  );
}
