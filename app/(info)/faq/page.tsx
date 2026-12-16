import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
export const metadata: Metadata = {
  title: "Frequently asked questions · Plentiful",
};
const questions = [
  [
    "How do I earn rewards?",
    "You earn 30% reward credit on the part of a successful purchase paid by card. We round earned credit down to the nearest cent. A $26 card payment earns $7.80 in credit.",
  ],
  [
    "Where can I use my credit?",
    "Use your available credit at any participating store on Plentiful. You can earn at one store and use it at another. Your wallet shows the amount currently available.",
  ],
  [
    "Can I choose how much credit to use?",
    "Yes. At checkout, enter a credit amount or choose Use max. You can also use no credit and pay the full amount by card. You cannot apply more than your available balance or the bill total.",
  ],
  [
    "Do purchases paid with credit earn more rewards?",
    "Only the card-funded part earns rewards. For example, a $36 bill paid with $10 credit and $26 by card earns $7.80. A fully credit-funded bill has no card charge and earns no additional credit.",
  ],
  [
    "How do I sign in?",
    "Enter any valid email address, select Continue with email, and enter 00000. No email is sent in this version. Your account stays signed in across visits until you sign out or the session expires.",
  ],
  [
    "Where can I find my orders?",
    "After a successful payment, your order page shows the merchant, bill and payment references, payment split, and rewards earned. Use Orders in the navigation to reopen past purchases.",
  ],
  [
    "What if my payment is declined or the connection drops?",
    "A declined payment leaves your reward balance unchanged. If the result is uncertain, recover the original payment receipt before starting another payment. The same payment reference prevents duplicate charges.",
  ],
  [
    "Are real funds used?",
    "No. Payments use simulated saved cards, and no real money is collected or transferred. You do not need to enter card or bank details.",
  ],
];
export default function FAQ() {
  return (
    <>
      <p className="market-kicker">A LITTLE CLARITY</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
        Your questions, answered.
      </h1>
      <p className="mt-5 max-w-2xl text-lg text-muted">
        Everything you need to know about shopping, rewards, and your account.
      </p>
      <div className="my-10 grid gap-3">
        {questions.map(([question, answer]) => (
          <details
            key={question}
            className="rounded-xl border border-edge bg-surface p-5 sm:p-6"
          >
            <summary className="min-h-11 cursor-pointer content-center font-semibold">
              {question}
            </summary>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">
              {answer}
            </p>
          </details>
        ))}
      </div>
      <section className="rounded-2xl bg-tint p-6">
        <h2 className="text-xl font-semibold">Still need a hand?</h2>
        <p className="mb-4 mt-2 text-muted">
          Find help with an order, your rewards, or your store.
        </p>
        <Button asChild className="market-primary">
          <Link href="/contact">
            Support <ArrowRight size={17} />
          </Link>
        </Button>
      </section>
    </>
  );
}
