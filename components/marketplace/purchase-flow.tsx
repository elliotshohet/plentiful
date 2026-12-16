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
  type MockAccount,
  type Purchase,
  type Bill,
} from "@/lib/contracts";
import { api, ApiError } from "@/lib/api-client";
import { field, money } from "@/lib/format";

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
  existingBill,
}: {
  merchant: (typeof mockMerchants)[number];
  account: MockAccount;
  onAccount: (a: MockAccount) => void;
  onClose: () => void;
  onComplete: (p: Purchase) => void;
  existingBill?: Bill;
}) {
  const [restored] = useState(() => {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem("plentiful-pending") ?? "null",
      );
      return saved?.customerId === account.id &&
        saved?.merchantId === merchant.id &&
        (!existingBill || saved.billId === existingBill.id)
        ? saved
        : null;
    } catch {
      return null;
    }
  });
  const [index, setIndex] = useState<number>(
    existingBill ? 0 : (restored?.index ?? 0),
  );
  const [quantity, setQuantity] = useState<number>(
    restored?.quantity ?? existingBill?.quantity ?? 1,
  );
  const [credit, setCredit] = useState<string>(
    restored?.credit ??
      (account.preferences?.autoCredit
        ? (
            Math.min(
              account.balance,
              existingBill?.total ?? merchant.items[0].cents,
            ) / 100
          ).toFixed(2)
        : "0.00"),
  );
  const [cardId, setCardId] = useState<string>(
    restored?.cardId ?? account.defaultCard,
  );
  const [outcome, setOutcome] = useState<string>(
    restored?.outcome ?? "approved",
  );
  const [step, setStep] = useState<"bill" | "review">(
    restored?.billId ? "review" : "bill",
  );
  const [billId, setBillId] = useState<string>(restored?.billId ?? "");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(Boolean(restored?.requestKey));
  const [error, setError] = useState(
    restored?.requestKey
      ? "A previous payment may have completed. Retry to recover its receipt."
      : "",
  );
  const requestId = useRef<string>(restored?.requestKey ?? "");
  const draftKey = useRef<string>(restored?.draftKey ?? crypto.randomUUID());
  const inFlight = useRef(false);
  function remember(extra: Record<string, unknown> = {}) {
    sessionStorage.setItem(
      "plentiful-pending",
      JSON.stringify({
        customerId: account.id,
        merchantId: merchant.id,
        index,
        quantity,
        credit,
        cardId,
        outcome,
        billId,
        draftKey: draftKey.current,
        requestKey: requestId.current,
        existingBill,
        ...extra,
      }),
    );
  }
  const item = merchant.items[index];
  const total = existingBill?.total ?? item.cents * quantity;
  const balance = accountBalance(account);
  const rewardCents = Math.round(Number(credit) * 100);
  const valid =
    /^\d+(\.\d{1,2})?$/.test(credit) &&
    Number.isSafeInteger(rewardCents) &&
    rewardCents >= 0 &&
    rewardCents <= Math.min(balance, total);
  const amounts = calculatePayment(total, valid ? rewardCents : 0, balance);
  async function review() {
    if (inFlight.current || !valid) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      remember({ billId: "", requestKey: "" });
      const bill =
        existingBill ??
        (await api<{ id: string; total: number }>("/api/bills", {
          method: "POST",
          body: JSON.stringify({
            customerId: account.id,
            merchantId: merchant.id,
            itemIndex: index,
            quantity,
            draftKey: draftKey.current,
          }),
        }));
      if (bill.total !== total)
        throw new Error(
          "The bill price changed. Refresh the shop before continuing.",
        );
      setBillId(bill.id);
      requestId.current = "";
      remember({ billId: bill.id, requestKey: "" });
      setStep("review");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function pay() {
    if (inFlight.current || !valid) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      if (!requestId.current) requestId.current = crypto.randomUUID();
      remember();
      const result = await api<{ receipt: Purchase }>("/api/checkout", {
        method: "POST",
        body: JSON.stringify({
          customerId: account.id,
          billId,
          requestKey: requestId.current,
          cardId,
          rewards: rewardCents,
          simulateFailure: outcome === "declined",
        }),
      });
      const updated = await api<MockAccount>("/api/accounts/" + account.id);
      sessionStorage.removeItem("plentiful-pending");
      onAccount(updated);
      onComplete(result.receipt);
    } catch (e) {
      if (e instanceof ApiError && e.status < 500) {
        setUncertain(false);
        requestId.current = "";
        remember({ requestKey: "" });
        if (e.code === "BALANCE_CHANGED") {
          try {
            const updated = await api<MockAccount>(
              "/api/accounts/" + account.id,
            );
            onAccount(updated);
          } catch {}
          setStep("bill");
        }
      } else setUncertain(true);
      setError((e as Error).message);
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
      {error && (
        <p role="alert" className="mb-3 text-danger">
          {error}
        </p>
      )}
      {step === "bill" ? (
        <div className="grid gap-3">
          <label className="grid gap-1">
            Product or service
            <NativeSelect
              disabled={Boolean(existingBill)}
              aria-label="Product or service"
              className={field}
              value={index}
              onChange={(e) => {
                draftKey.current = crypto.randomUUID();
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
              disabled={Boolean(existingBill)}
              aria-label="Quantity"
              className={field}
              value={quantity}
              onChange={(e) => {
                draftKey.current = crypto.randomUUID();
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
          disabled={!valid || busy}
          className="market-primary w-full"
          onClick={() => void review()}
        >
          {busy ? "Preparing bill…" : "Review payment"}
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
                  disabled={busy || uncertain}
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
                  disabled={busy || uncertain}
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
            disabled={busy || uncertain}
            onClick={() => {
              draftKey.current = crypto.randomUUID();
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
