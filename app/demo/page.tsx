"use client";
import Link from "next/link";
import { useAccount } from "@/lib/use-account";
import { SiteHeader } from "@/components/ui/site-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
export default function Demo() {
  const { account } = useAccount();
  const role = account?.role ?? "customer";
  const scenarios = [
    {
      name: "Approved payment",
      text: "Build a bill and approve it with a fictional saved card.",
      url: "/?scenario=approved",
    },
    {
      name: "Declined payment",
      text: "A recorded decline leaves credit unchanged. Change the result to approve and retry.",
      url: "/?scenario=declined",
    },
    {
      name: "Delayed approval",
      text: "A 1.5-second mock delay makes the submitting state visible.",
      url: "/?scenario=delayed",
    },
    {
      name: "Lost success response",
      text: "Complete a payment, deliberately lose its response, then recover the same receipt. Try full credit funding too.",
      url: "/?scenario=lost-response",
    },
    {
      name: "Offline preview",
      text: "API requests report simulated connection errors. Use navigation to return here.",
      url: "/?scenario=offline",
    },
    {
      name: "Empty account",
      text: "Select Taylor Chen for a fresh profile, zero balance, and empty order history.",
      url: "/account?persona=newcomer",
    },
    {
      name: "Audit attention example",
      text: "View a clearly labeled synthetic attention state without modifying the real ledger.",
      url: "/admin?scenario=attention",
    },
  ];
  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-5xl px-4 py-8"
      >
        <h1 className="text-3xl font-semibold">Demo tools</h1>
        <p className="my-4 text-muted">
          Choose a workspace or deterministic scenario. Identities, cards, and
          all purchases are simulated. Financial records stay in PostgreSQL.
        </p>
        <section className="mb-6 grid gap-3 sm:grid-cols-3">
          {(role === "admin"
            ? [{ name: "Operations", url: "/admin" }]
            : role === "merchant"
              ? [{ name: "Merchant", url: "/merchant" }]
              : [{ name: "Customer", url: "/account" }]
          ).map((p) => (
            <Button
              key={p.name}
              asChild
              className="border border-edge bg-surface"
            >
              <Link href={p.url}>{p.name} workspace</Link>
            </Button>
          ))}
        </section>
        <section className="grid gap-4 sm:grid-cols-2">
          {scenarios
            .filter((s) =>
              role === "admin"
                ? s.url.includes("attention")
                : role === "customer"
                  ? !s.url.includes("attention")
                  : false,
            )
            .map((s) => (
              <Card key={s.name} className="border border-edge bg-surface p-5">
                <h2 className="text-xl font-semibold">{s.name}</h2>
                <p className="my-3 text-sm text-muted">{s.text}</p>
                <Button asChild className="market-primary">
                  <Link href={s.url}>Open scenario</Link>
                </Button>
              </Card>
            ))}
        </section>
      </main>
    </div>
  );
}
