import type { Metadata } from "next";
import Link from "next/link";
import { ReceiptText, Wallet, Store, ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
export const metadata: Metadata = { title: "Support · Plentiful" };
export default function Contact() {
  return (
    <>
      <p className="market-kicker">HERE TO HELP</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
        Let’s point you
        <br />
        in the right direction.
      </h1>
      <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">
        Find the details you need for an order, your reward credit, or your
        store account.
      </p>
      <div className="my-10 grid gap-4 md:grid-cols-3">
        {[
          {
            icon: ReceiptText,
            title: "An order or payment",
            text: "Open your order to review the payment split and find your bill and payment references.",
            href: "/orders",
            action: "Find an order",
          },
          {
            icon: Wallet,
            title: "Your reward credit",
            text: "Check your balance, saved card, and the credit earned or used on previous visits.",
            href: "/account?section=Wallet",
            action: "Open your wallet",
          },
          {
            icon: Store,
            title: "Your store",
            text: "Sign in with your merchant account to review bills and confirm customer payments.",
            href: "/account?login=merchant",
            action: "Merchant sign-in",
          },
        ].map(({ icon: Icon, title, text, href, action }) => (
          <Card
            key={title}
            className="flex flex-col border border-edge bg-surface p-6"
          >
            <Icon size={24} aria-hidden="true" className="mb-5 text-accent" />
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="mb-5 mt-3 flex-1 text-sm leading-relaxed text-muted">
              {text}
            </p>
            <Button asChild className="justify-start border border-edge">
              <Link href={href}>
                {action}
                <ArrowUpRight size={16} />
              </Link>
            </Button>
          </Card>
        ))}
      </div>
      <section className="rounded-2xl bg-tint p-6 sm:p-8">
        <h2 className="text-2xl font-semibold">
          A quick answer may be closer.
        </h2>
        <p className="mb-5 mt-3 max-w-2xl leading-relaxed text-muted">
          Our frequently asked questions explain how rewards work, what to do
          after a declined payment, and how to recover a payment receipt.
        </p>
        <Button asChild className="market-primary">
          <Link href="/faq">
            Browse the FAQ <ArrowUpRight size={17} />
          </Link>
        </Button>
        <p className="mt-5 text-sm text-muted">
          Live support and message delivery are not available in this version.
        </p>
      </section>
    </>
  );
}
