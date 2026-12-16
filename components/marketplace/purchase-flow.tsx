"use client";
import { useRef, useState } from "react";
import { Check, CreditCard, LoaderCircle, ReceiptText } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { mockMerchants } from "@/lib/mock-catalog";
import { calculatePayment } from "@/lib/rewards";
import {
  accountBalance,
  readAccounts,
  recordPurchase,
  saveAccount,
  type MockAccount,
  type Purchase,
} from "@/lib/mock-accounts";
import { field, money } from "./account-panel";

export function Receipt({
  purchase: p,
  onClose,
}: {
  purchase: Purchase;
  onClose: () => void;
}) {
  return (
    <Modal
      title="Purchase confirmed"
      description="Demo receipt. No real funds were transferred."
      onClose={onClose}
    >
      <div
        role="status"
        className="receipt-confirmation mb-4 flex items-center gap-2 text-accent"
      >
        <Check className="receipt-check" size={22} />
        Paid successfully
      </div>
      <h3 className="text-lg font-semibold">{p.merchant}</h3>
      <p>
        {p.quantity} × {p.item}
      </p>
      <dl className="purchase-summary">
        <dt>Bill total</dt>
        <dd>{money(p.total)}</dd>
        <dt>Reward credit used</dt>
        <dd>{money(p.rewards)}</dd>
        <dt>Demo card paid</dt>
        <dd>{money(p.card)}</dd>
        <dt>Reward credit earned</dt>
        <dd>{money(p.earned)}</dd>
      </dl>
      <p className="text-sm">
        {p.card ? p.cardLabel : "Fully paid with reward credit"}
      </p>
      <p className="mt-2 text-sm text-muted">
        {new Date(p.date).toLocaleString()}
      </p>
      <p className="mt-2 break-all font-mono text-xs">Reference {p.id}</p>
      <Button className="market-primary mt-5 w-full" onClick={onClose}>
        Continue shopping
      </Button>
    </Modal>
  );
}

export function PurchaseFlow({
  merchant,
  account,
  onAccount,
  onClose,
  onComplete,
}: {
  merchant: (typeof mockMerchants)[number];
  account: MockAccount;
  onAccount: (a: MockAccount) => void;
  onClose: () => void;
  onComplete: (p: Purchase) => void;
}) {
  const [index, setIndex] = useState(0),
    [quantity, setQuantity] = useState(1);
  const [credit, setCredit] = useState(
      account.preferences?.autoCredit
        ? (
            Math.min(accountBalance(account), merchant.items[0].cents) / 100
          ).toFixed(2)
        : "0.00",
    ),
    [cardId, setCardId] = useState(account.defaultCard);
  const [outcome, setOutcome] = useState("approved");
  const [step, setStep] = useState<"bill" | "review">("bill");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const requestId = useRef("");
  const inFlight = useRef(false);
  const item = merchant.items[index];
  const total = item.cents * quantity;
  const balance = accountBalance(account);
  const rewardCents = Math.round(Number(credit) * 100);
  const valid =
    /^\d+(\.\d{1,2})?$/.test(credit) &&
    Number.isSafeInteger(rewardCents) &&
    rewardCents >= 0 &&
    rewardCents <= Math.min(balance, total);
  const amounts = calculatePayment(total, valid ? rewardCents : 0, balance);
  const card = account.cards.find((c) => c.id === cardId) ?? account.cards[0];
  async function pay() {
    if (inFlight.current || !valid) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    if (!requestId.current) requestId.current = crypto.randomUUID();
    try {
      // One local origin lock serializes balance changes across tabs.
      await navigator.locks.request("plentiful-mock-payment", async () => {
        await new Promise((resolve) => setTimeout(resolve, 700));
        const latest = readAccounts().find((a) => a.id === account.id);
        if (!latest)
          throw new Error("Demo account unavailable. Please sign in again.");
        const existing = latest.purchases.find(
          (p) => p.id === requestId.current,
        );
        if (existing) {
          onAccount(latest);
          onComplete(existing);
          return;
        }
        if (accountBalance(latest) !== balance) {
          onAccount(latest);
          setStep("bill");
          throw new Error(
            "Your credit changed in another tab. Review your bill again.",
          );
        }
        const date = new Date().toISOString();
        if (outcome === "declined" && amounts.card > 0) {
          const next = {
            ...latest,
            attempts: [
              {
                id: crypto.randomUUID(),
                merchant: merchant.name,
                date,
                total,
                outcome: "declined" as const,
              },
              ...latest.attempts,
            ],
          };
          saveAccount(next);
          onAccount(next);
          throw new Error(
            "Demo card declined. Your credit is unchanged. Select Approve payment and try again.",
          );
        }
        const purchase = {
          id: requestId.current,
          merchant: merchant.name,
          item: item.name,
          quantity,
          total,
          rewards: rewardCents,
          date,
          cardLabel: card.label + " •••• " + card.last4,
        };
        let next = recordPurchase(latest, purchase);
        next = {
          ...next,
          attempts: [
            {
              id: requestId.current,
              merchant: merchant.name,
              date,
              total,
              outcome: "paid",
            },
            ...next.attempts,
          ],
        };
        saveAccount(next);
        onAccount(next);
        onComplete(next.purchases[0]);
      });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Payment could not be saved. Please retry.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      title={step === "bill" ? "Your bill" : "Review your payment"}
      description={
        merchant.name + " · Simulated checkout with fictional saved cards"
      }
      onClose={onClose}
      busy={busy}
    >
      <p
        key={step}
        className="billing-step mb-3 flex items-center gap-2 text-sm text-accent"
      >
        <ReceiptText size={17} />
        {step === "bill" ? "1. Build your bill" : "2. Confirm payment"}
      </p>
      {step === "bill" ? (
        <div className="grid gap-3">
          <label className="grid gap-1">
            Product or service
            <NativeSelect
              aria-label="Product or service"
              className={field}
              value={index}
              onChange={(e) => {
                setIndex(Number(e.target.value));
                setCredit("0.00");
              }}
            >
              {merchant.items.map((i, n) => (
                <option key={i.name} value={n}>
                  {i.name} · {money(i.cents)}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="grid gap-1">
            Quantity
            <NativeSelect
              aria-label="Quantity"
              className={field}
              value={quantity}
              onChange={(e) => {
                setQuantity(Number(e.target.value));
                setCredit("0.00");
              }}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </NativeSelect>
          </label>
          <p className="text-sm text-muted">
            Demo prices include applicable taxes. No additional fees.
          </p>
          <div className="rounded-lg bg-tint p-3">
            <label className="grid gap-1">
              Reward credit to apply
              <Input
                inputMode="decimal"
                value={credit}
                onChange={(e) => setCredit(e.target.value)}
                className={field}
                aria-invalid={!valid}
                aria-describedby="credit-help"
              />
            </label>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span id="credit-help" className="text-sm">
                {money(balance)} available
              </span>
              <Button
                className="border border-edge"
                onClick={() =>
                  setCredit((Math.min(balance, total) / 100).toFixed(2))
                }
              >
                Use max
              </Button>
            </div>
            {!valid && (
              <p role="alert" className="text-sm text-danger">
                Enter an amount from $0.00 to {money(Math.min(balance, total))}.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-lg bg-tint p-3">
          <strong>
            {quantity} × {item.name}
          </strong>
          <p className="mt-1 text-sm">At {merchant.name}</p>
        </div>
      )}
      <dl className="purchase-summary">
        <dt>Bill total</dt>
        <dd>{money(total)}</dd>
        <dt>Credit applied</dt>
        <dd>−{money(valid ? rewardCents : 0)}</dd>
        <dt>Card charge</dt>
        <dd>{money(amounts.card)}</dd>
        <dt>Credit you’ll earn</dt>
        <dd>{money(amounts.earned)}</dd>
      </dl>
      {step === "bill" ? (
        <Button
          disabled={!valid}
          className="market-primary w-full"
          onClick={() => {
            requestId.current = "";
            setStep("review");
            setError("");
          }}
        >
          Review payment
        </Button>
      ) : (
        <>
          {amounts.card > 0 ? (
            <div className="mb-4 grid gap-3">
              <label className="grid gap-1">
                <span className="flex items-center gap-2">
                  <CreditCard size={17} />
                  Saved demo card
                </span>
                <NativeSelect
                  className={field}
                  value={cardId}
                  disabled={busy}
                  onChange={(e) => setCardId(e.target.value)}
                >
                  {account.cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} •••• {c.last4}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="grid gap-1">
                Test payment result
                <NativeSelect
                  aria-label="Test payment result"
                  className={field}
                  value={outcome}
                  disabled={busy}
                  onChange={(e) => setOutcome(e.target.value)}
                >
                  <option value="approved">Approve payment</option>
                  <option value="declined">Decline payment</option>
                </NativeSelect>
              </label>
            </div>
          ) : (
            <p className="mb-4 text-sm">
              Fully funded with credit. No card charge or additional rewards.
            </p>
          )}
          {error && (
            <p role="alert" className="mb-3 text-danger">
              {error}
            </p>
          )}
          <Button
            disabled={busy}
            className="market-primary w-full"
            onClick={pay}
          >
            {busy ? (
              <>
                <LoaderCircle className="spin" size={18} />
                Processing demo payment…
              </>
            ) : amounts.card ? (
              "Pay " + money(amounts.card) + " by demo card"
            ) : (
              "Pay with credit"
            )}
          </Button>
          <Button
            className="mt-2 w-full"
            disabled={busy}
            onClick={() => {
              setStep("bill");
              setError("");
            }}
          >
            Edit bill
          </Button>
        </>
      )}
      <p className="mt-3 text-center text-xs text-muted">
        No real money moves. Reward credit is for future demo visits.
      </p>
    </Modal>
  );
}
