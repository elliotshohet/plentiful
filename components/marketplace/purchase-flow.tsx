"use client";
import { useEffect, useRef, useState } from "react";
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
import {
  loadIntent,
  receiptSchema,
  type Submission,
} from "@/lib/checkout-intent";
import { invalidateAccount, markAccountStale } from "@/lib/use-account";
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
      description="Your payment details and reward credit."
      onClose={onClose}
    >
      <ReceiptDetails purchase={p} />
      <Button className="market-primary mt-5 w-full" onClick={onClose}>
        Continue shopping
      </Button>
    </Modal>
  );
}

export function ReceiptDetails({ purchase: p }: { purchase: Purchase }) {
  return (
    <>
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
        <dt>Card paid</dt>
        <dd>{money(p.card)}</dd>
        <dt>Reward credit earned</dt>
        <dd>{money(p.earned)}</dd>
      </dl>
      <p className="text-sm">
        {p.card
          ? p.cardLabel.replace(/\bdemo /gi, "")
          : "Fully paid with reward credit"}
      </p>
      <p className="mt-2 text-sm text-muted">
        {new Date(p.date).toLocaleString()}
      </p>
      <p className="mt-2 break-all font-mono text-xs">Bill {p.billId}</p>
      <p className="mt-2 break-all font-mono text-xs">Payment {p.id}</p>
    </>
  );
}

export function PurchaseFlow({
  merchant,
  account,
  onAccount,
  onClose,
  onComplete,
  existingBill,
  onSignIn,
  hidden = false,
}: {
  merchant: (typeof mockMerchants)[number];
  account: MockAccount | null;
  onSignIn?: () => void;
  hidden?: boolean;
  onAccount: (a: MockAccount) => void;
  onClose: () => void;
  onComplete: (p: Purchase) => void;
  existingBill?: Bill;
}) {
  const [restored] = useState(() => {
    const value = loadIntent();
    return value &&
      account &&
      value.customerId === account.id &&
      value.merchantId === merchant.id &&
      (!existingBill || value.billId === existingBill.id)
      ? value
      : null;
  });
  type Phase =
    "bill" | "preparing" | "review" | "submitting" | "uncertain" | "declined";
  const [phase, setPhase] = useState<Phase>(
    restored?.submission ? "uncertain" : restored?.billId ? "review" : "bill",
  );
  const step = phase === "bill" || phase === "preparing" ? "bill" : "review";
  const busy = phase === "preparing" || phase === "submitting",
    uncertain = phase === "uncertain";
  const [index, setIndex] = useState(existingBill ? 0 : (restored?.index ?? 0));
  const [quantity, setQuantity] = useState(
    restored?.quantity ?? existingBill?.quantity ?? 1,
  );
  const [credit, setCredit] = useState(
    restored?.credit ??
      (account?.preferences?.autoCredit
        ? (
            Math.min(
              account?.balance ?? 0,
              existingBill?.total ?? merchant.items[0].cents,
            ) / 100
          ).toFixed(2)
        : "0.00"),
  );
  const [cardId, setCardId] = useState(
    restored?.cardId ?? account?.defaultCard ?? "everyday",
  );
  const [outcome, setOutcome] = useState<
    "approved" | "declined" | "delayed" | "lost-response"
  >(
    restored?.outcome ??
      (["approved", "declined", "delayed", "lost-response"].includes(
        new URLSearchParams(location.search).get("scenario") ?? "",
      )
        ? (new URLSearchParams(location.search).get("scenario") as "approved")
        : "approved"),
  );
  const [billId, setBillId] = useState(
    restored?.billId ?? existingBill?.id ?? "",
  );
  const [error, setError] = useState(
    restored?.submission
      ? "A payment may have completed. Recover its original receipt."
      : "",
  );
  const lossDelivered = useRef(restored?.lossDelivered ?? false);
  const submission = useRef<Submission | null>(restored?.submission ?? null);
  const draftKey = useRef(restored?.draftKey ?? crypto.randomUUID());
  const inFlight = useRef(false);
  const item = merchant.items[index] ?? merchant.items[0];
  const total =
    submission.current && restored
      ? restored.total
      : (existingBill?.total ?? item.cents * quantity);
  const balance = account ? accountBalance(account) : 0;
  const rewardCents = Math.round(Number(credit) * 100);
  const valid =
    /^\d+(\.\d{1,2})?$/.test(credit) &&
    Number.isSafeInteger(rewardCents) &&
    rewardCents >= 0 &&
    rewardCents <= Math.min(balance, total);
  // Recovery always displays and replays the submitted funding, independently of today's balance.
  const amounts = calculatePayment(
    total,
    submission.current?.rewards ?? (valid ? rewardCents : 0),
    submission.current ? total : balance,
  );
  function remember(extra: Record<string, unknown> = {}) {
    if (!account) return;
    sessionStorage.setItem(
      "plentiful-pending",
      JSON.stringify({
        version: 1,
        customerId: account.id,
        merchantId: merchant.id,
        index,
        quantity,
        credit,
        cardId,
        outcome,
        billId,
        draftKey: draftKey.current,
        total,
        submission: submission.current,
        lossDelivered: lossDelivered.current,
        ...extra,
      }),
    );
  }
  async function review() {
    if (!account) {
      onSignIn?.();
      return;
    }
    if (inFlight.current || !valid) return;
    inFlight.current = true;
    setPhase("preparing");
    setError("");
    try {
      remember({ billId: "", submission: null });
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
          "The price changed. Refresh the shop before continuing.",
        );
      setBillId(bill.id);
      submission.current = null;
      remember({ billId: bill.id, submission: null });
      setPhase("review");
    } catch (e) {
      setError((e as Error).message);
      setPhase("bill");
    } finally {
      inFlight.current = false;
    }
  }
  async function pay() {
    if (!account) {
      onSignIn?.();
      return;
    }
    if (inFlight.current || (!submission.current && !valid)) return;
    inFlight.current = true;
    invalidateAccount();
    setPhase("submitting");
    setError("");
    try {
      submission.current ??= {
        customerId: account.id,
        billId,
        requestKey: crypto.randomUUID(),
        cardId: cardId as "everyday" | "weekend",
        rewards: rewardCents,
        simulateFailure: outcome === "declined",
        scenario: outcome,
      };
      remember();
      const result = await api<{ receipt: Purchase }>("/api/checkout", {
        method: "POST",
        body: JSON.stringify(submission.current),
      });
      if (
        submission.current.scenario === "lost-response" &&
        !lossDelivered.current
      ) {
        lossDelivered.current = true;
        remember();
        throw new ApiError(
          0,
          "TRANSPORT",
          "The payment completed but its response was lost. Recover its receipt.",
        );
      }
      const parsed = receiptSchema.safeParse(result.receipt);
      if (!parsed.success)
        throw new ApiError(
          200,
          "PROTOCOL",
          "Payment response was incomplete. Recover the original receipt.",
        );
      sessionStorage.removeItem("plentiful-pending");
      // Receipt success is independent of a subsequent account refresh.
      onComplete(parsed.data);
      void api<MockAccount>("/api/accounts/" + account.id)
        .then(onAccount)
        .catch(() =>
          markAccountStale(
            "Payment confirmed. Your balance could not be refreshed. Retry account load.",
          ),
        );
    } catch (e) {
      if (e instanceof ApiError && e.definitive) {
        submission.current = null;
        remember({ submission: null });
        setPhase(e.code === "DECLINED" ? "declined" : "bill");
        if (e.code === "BALANCE_CHANGED")
          void api<MockAccount>("/api/accounts/" + account.id)
            .then(onAccount)
            .catch(() => {});
      } else setPhase("uncertain");
      setError((e as Error).message);
    } finally {
      inFlight.current = false;
    }
  }
  async function editBill(cancel = false) {
    if (!account) return;
    if (inFlight.current || uncertain) return;
    setPhase("preparing");
    setError("");
    try {
      if (billId && (!existingBill || existingBill.status === "draft"))
        await api("/api/bills/" + billId, {
          method: "DELETE",
          body: JSON.stringify({ customerId: account.id }),
        });
      sessionStorage.removeItem("plentiful-pending");
      setBillId("");
      submission.current = null;
      draftKey.current = crypto.randomUUID();
      if (cancel) onClose();
      else setPhase("bill");
    } catch (e) {
      setError((e as Error).message);
      setPhase("review");
    }
  }
  const previousIdentity = useRef(account?.id);
  useEffect(() => {
    if (previousIdentity.current && previousIdentity.current !== account?.id)
      onClose();
    else if (account) previousIdentity.current = account.id;
  }, [account?.id]);
  const startedAsGuest = useRef(!account);
  useEffect(() => {
    if (!account || !startedAsGuest.current) return;
    startedAsGuest.current = false;
    setCardId(account.defaultCard);
    if (account.preferences.autoCredit)
      setCredit((Math.min(account.balance, total) / 100).toFixed(2));
  }, [account?.id]);
  if (hidden) return null;
  return (
    <Modal
      title={step === "bill" ? "Your bill" : "Review your payment"}
      description={merchant.name + " · Review your bill and choose how to pay"}
      onClose={onClose}
      busy={busy}
    >
      <p
        key={step}
        className="billing-step mb-3 flex items-center gap-2 text-sm text-accent"
      >
        <ReceiptText size={17} />
        <span role="status">
          {busy
            ? "Preparing your bill…"
            : uncertain
              ? "Recovering original payment"
              : step === "bill"
                ? "1. Build your bill"
                : "2. Confirm payment"}
        </span>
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
            Prices include applicable taxes. No additional fees.
          </p>
          {account ? (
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
                  Enter an amount from $0.00 to{" "}
                  {money(Math.min(balance, total))}.
                </p>
              )}
            </div>
          ) : (
            <p className="rounded-lg bg-tint p-3 text-sm">
              Sign in at checkout to use your reward credit.
            </p>
          )}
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
          {busy
            ? "Preparing bill…"
            : account
              ? "Review payment"
              : "Continue to checkout"}
        </Button>
      ) : (
        <>
          {amounts.card > 0 ? (
            <div className="mb-4 grid gap-3">
              <label className="grid gap-1">
                <span className="flex items-center gap-2">
                  <CreditCard size={17} />
                  Saved card
                </span>
                <NativeSelect
                  className={field}
                  value={cardId}
                  disabled={busy || uncertain}
                  onChange={(e) => setCardId(e.target.value)}
                >
                  {account?.cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} •••• {c.last4}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <details>
                <summary>Payment testing</summary>
                <label className="grid gap-1">
                  Test payment result
                  <NativeSelect
                    aria-label="Test payment result"
                    className={field}
                    value={outcome}
                    disabled={busy || uncertain}
                    onChange={(e) =>
                      setOutcome(e.target.value as typeof outcome)
                    }
                  >
                    <option value="approved">Approve payment</option>
                    <option value="declined">Decline payment</option>
                    <option value="delayed">Delay approval</option>
                    <option value="lost-response">
                      Approve then lose response
                    </option>
                  </NativeSelect>
                </label>
              </details>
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
                Processing payment…
              </>
            ) : uncertain ? (
              "Recover payment receipt"
            ) : amounts.card ? (
              "Pay " + money(amounts.card) + " by card"
            ) : (
              "Pay with credit"
            )}
          </Button>
          <Button
            className="mt-2 w-full"
            disabled={busy || uncertain}
            onClick={() => void editBill()}
          >
            Edit bill
          </Button>
          {!uncertain && (!existingBill || existingBill.status === "draft") && (
            <Button
              className="mt-2 w-full border border-edge"
              disabled={busy}
              onClick={() => void editBill(true)}
            >
              Cancel quote
            </Button>
          )}
        </>
      )}
      <p className="mt-3 text-center text-xs text-muted">
        No real money moves in this checkout. Reward credit can be used on
        future visits.
      </p>
    </Modal>
  );
}
