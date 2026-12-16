"use client";
import { Wordmark } from "@/components/ui/wordmark";
import { demoMerchants } from "@/lib/demo-merchants";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Table } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { calculatePayment } from "@/lib/rewards";
import { useEffect, useState, useCallback } from "react";
import {
  ArrowUpRight,
  Compass,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Gift,
  Leaf,
  MapPin,
  ShieldCheck,
  Sparkles,
  Store,
  Scissors,
  LoaderCircle,
  Clock,
  ReceiptText,
} from "lucide-react";
type Bill = {
  id: string;
  merchant_id: string;
  name: string;
  category: string;
  total: number;
  status: string;
  payment_id: string;
  card: number;
  rewards: number;
  earned: number;
  paid_at: string;
};
type Transaction = {
  id: string;
  bill_id: string;
  name: string;
  merchant_id: string;
  total: number;
  card: number;
  rewards: number;
  earned: number;
  created_at: string;
};
type Data = { balance: number; bills: Bill[]; transactions: Transaction[] };
const money = (c: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    c / 100,
  );
export default function Home() {
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [view, setView] = useState("Discover"),
    [selected, setSelected] = useState("sunday"),
    [useRewards, setUseRewards] = useState(false),
    [rewardInput, setRewardInput] = useState(""),
    [fail, setFail] = useState(false),
    [busy, setBusy] = useState(false),
    [payError, setPayError] = useState(""),
    [receipt, setReceipt] = useState<Bill | null>(null),
    [merchant, setMerchant] = useState("sunday");
  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/data", { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setData(d);
      setError("");
      return d as Data;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load");
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  useEffect(() => {
    if (view !== "Merchant view") return;
    const timer = setInterval(() => refresh(), 5000);
    return () => clearInterval(timer);
  }, [view, refresh]);
  const bill = data?.bills.find(
    (b) => b.merchant_id === selected && b.status === "pending",
  );
  const max = Math.min(data?.balance ?? 0, bill?.total ?? 0);
  const parsed = Math.round(Number(rewardInput) * 100);
  const rewardError =
    useRewards && !/^\d+(?:\.\d{1,2})?$/.test(rewardInput.trim())
      ? "Enter an amount with up to two decimal places."
      : useRewards && (!Number.isSafeInteger(parsed) || parsed > max)
        ? `Enter an amount up to ${money(max)}.`
        : "";
  const applied = useRewards && !rewardError ? parsed : 0;
  const { card, earned } = bill
    ? calculatePayment(bill.total, applied, data?.balance ?? 0)
    : { card: 0, earned: 0 };
  async function pay() {
    if (!bill || busy || rewardError) return;
    setBusy(true);
    setPayError("");
    try {
      const r = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billId: bill.id,
          rewards: applied,
          simulateFailure: fail,
        }),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error);
      const updated = await refresh();
      setReceipt(
        updated?.bills.find((b) => b.id === bill.id) ?? {
          ...bill,
          status: "paid",
          card,
          rewards: applied,
          earned,
        },
      );
    } catch (e) {
      setPayError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }
  function choose(id: string) {
    setSelected(id);
    setPayError("");
    setReceipt(null);
    setUseRewards(false);
    setRewardInput(
      (
        Math.min(
          data?.balance ?? 0,
          data?.bills.find(
            (b) => b.merchant_id === id && b.status === "pending",
          )?.total ?? 0,
        ) / 100
      ).toFixed(2),
    );
  }
  return (
    <div className="app-shell">
      <header className="header">
        <a className="brand" href="/" aria-label="Plentiful home">
          <Wordmark className="brand-logo" />
        </a>
        <nav>
          {["Discover", "Activity", "Merchant view"].map((v) => (
            <Button
              key={v}
              aria-current={view === v ? "page" : undefined}
              disabled={busy}
              className={view === v ? "nav-active" : ""}
              onClick={() => {
                setView(v);
                setReceipt(null);
              }}
            >
              {v === "Discover" ? (
                <Compass size={16} aria-hidden="true" />
              ) : v === "Activity" ? (
                <ReceiptText size={16} aria-hidden="true" />
              ) : (
                <Store size={16} aria-hidden="true" />
              )}
              {v}
            </Button>
          ))}
        </nav>
        <div className="account">
          <span className="location">
            <MapPin size={14} /> Portland, OR
          </span>
          <div className="avatar">AM</div>
          <span className="account-name">
            Alex M.
            <ChevronDown size={14} />
          </span>
        </div>
      </header>
      <main>
        <a
          className="mb-4 inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4"
          href="/marketplace"
        >
          Explore the marketplace demo →
        </a>
        <div className="intro">
          <div>
            <h1>
              {view === "Merchant view"
                ? "Merchant payments"
                : view === "Activity"
                  ? "Payment activity"
                  : "Pay for your visit"}
            </h1>
            <p>
              {view === "Merchant view"
                ? "A clear view of your bills, payments, and happy regulars."
                : view === "Activity"
                  ? "Your payments and rewards, all in one place."
                  : "Choose a merchant to review your bill and pay."}
            </p>
          </div>
        </div>
        {error ? (
          <div className="error-box">
            <strong>Let’s get connected</strong>
            <p>{error}</p>
            <Button className="primary" onClick={() => refresh()}>
              Try again <ArrowRight size={16} />
            </Button>
          </div>
        ) : !data ? (
          <div className="loading" role="status">
            <LoaderCircle className="spin" /> Loading bills and rewards…
          </div>
        ) : (
          <>
            {view === "Discover" ? (
              <>
                <Card as="section" className="overview view-enter">
                  <div className="wallet-card">
                    <div className="wallet-top">
                      <span>
                        <Gift size={17} /> YOUR PLENTIFUL REWARDS
                      </span>
                      <span className="wallet-symbol">✳</span>
                    </div>
                    <div className="balance">{money(data.balance)}</div>
                    <div className="wallet-bottom">
                      <p>A little something for your next visit.</p>
                      <span>
                        Ready to use <ArrowUpRight size={15} />
                      </span>
                    </div>
                  </div>
                  <div className="how-card">
                    <div className="small-icon">
                      <Sparkles size={21} />
                    </div>
                    <div>
                      <h3>Earn 30% in reward credit</h3>
                      <p>
                        Earn on the amount you pay by card. Use your credit at
                        either participating merchant.
                      </p>
                    </div>
                  </div>
                </Card>
                <div className="content-grid view-enter">
                  <section className="places">
                    <div className="section-heading">
                      <div>
                        <h2>Choose a merchant</h2>
                      </div>
                    </div>
                    <div className="merchant-cards">
                      {demoMerchants.map((m) => (
                        <Button
                          key={m.id}
                          className={
                            "merchant-card " +
                            (selected === m.id ? "selected" : "")
                          }
                          aria-pressed={selected === m.id}
                          disabled={busy}
                          onClick={() => choose(m.id)}
                        >
                          <div className={"merchant-photo " + m.id}>
                            <span className="storefront-art" aria-hidden="true">
                              {m.id === "sunday" ? <Scissors /> : <Sparkles />}
                            </span>
                            <span className="photo-arrow">
                              <ArrowUpRight size={17} />
                            </span>
                          </div>
                          <div className="merchant-body">
                            <h3>
                              {m.name}
                              {selected === m.id && (
                                <span className="selected-dot">
                                  <Check size={12} />
                                </span>
                              )}
                            </h3>
                            <p>
                              {data.bills.some(
                                (b) =>
                                  b.merchant_id === m.id &&
                                  b.status === "pending",
                              )
                                ? `Bill due · ${money(data.bills.find((b) => b.merchant_id === m.id && b.status === "pending")!.total)}`
                                : "Bill paid"}
                            </p>
                            <div className="merchant-meta">
                              <span>{m.category}</span>
                              <span>
                                <MapPin size={11} />
                                {m.location}
                              </span>
                            </div>
                          </div>
                        </Button>
                      ))}
                    </div>
                  </section>
                  <Card
                    as="aside"
                    className="checkout"
                    aria-labelledby="checkout-title"
                    aria-busy={busy}
                  >
                    <div className="checkout-title">
                      <span className="small-icon">
                        <ReceiptText size={19} />
                      </span>
                      <h2 id="checkout-title">Checkout</h2>
                    </div>
                    {receipt ? (
                      <div className="success" role="status">
                        <span className="success-check">
                          <Check size={28} />
                        </span>
                        <span className="eyebrow">YOU’RE ALL SET</span>
                        <h2>Payment confirmed</h2>
                        <p>Your payment to {receipt.name} is confirmed.</p>
                        <div className="success-total">
                          {money(receipt.total)}
                        </div>
                        <div className="earned-banner">
                          <Sparkles size={18} />
                          <div>
                            <strong>{money(receipt.earned)} earned</strong>
                            <span>Available for future visits.</span>
                          </div>
                        </div>
                        <div className="receipt-details">
                          <span>
                            Rewards used <b>{money(receipt.rewards)}</b>
                          </span>
                          <span>
                            Demo card <b>{money(receipt.card)}</b>
                          </span>
                          <span>
                            Bill reference <b>{receipt.id}</b>
                          </span>
                          <span>
                            Reward balance <b>{money(data.balance)}</b>
                          </span>
                        </div>
                        <Button
                          className="primary"
                          onClick={() =>
                            choose(selected === "sunday" ? "form" : "sunday")
                          }
                        >
                          Explore your next visit <ArrowRight size={16} />
                        </Button>
                        <Button
                          className="text-button"
                          onClick={() => setView("Activity")}
                        >
                          View receipt & activity
                        </Button>
                      </div>
                    ) : bill ? (
                      <>
                        <div className="bill-merchant" key={bill.id}>
                          <div className="merchant-logo">
                            {selected === "sunday" ? (
                              <Scissors size={23} />
                            ) : (
                              <Leaf size={23} />
                            )}
                          </div>
                          <div>
                            <h3>{bill.name}</h3>
                            <span>
                              Bill #{bill.id}{" "}
                              <span className="middle-dot">·</span> Today
                            </span>
                          </div>
                          <Badge className="open-label">Unpaid</Badge>
                        </div>
                        <p className="mb-2 text-sm text-slate-600">
                          {
                            demoMerchants.find((m) => m.id === bill.merchant_id)
                              ?.service
                          }
                        </p>
                        <div className="amount-due">
                          <span>Amount due</span>
                          <strong>{money(bill.total)}</strong>
                        </div>
                        <div className="rewards-box">
                          <div className="reward-control">
                            <span className="reward-label">
                              <Gift size={17} /> Use Plentiful rewards
                            </span>
                            <Switch
                              checked={useRewards}
                              disabled={busy}
                              aria-label="Use Plentiful rewards"
                              onCheckedChange={(checked) => {
                                setUseRewards(checked);
                                if (checked && !rewardInput)
                                  setRewardInput((max / 100).toFixed(2));
                              }}
                            />
                          </div>
                          <div className="reward-available">
                            {money(data.balance)} available
                          </div>
                          {useRewards && (
                            <div className="reward-amount">
                              <label htmlFor="reward-amount">
                                Reward credit to apply
                              </label>
                              <div>
                                <span>$</span>
                                <Input
                                  id="reward-amount"
                                  aria-invalid={!!rewardError}
                                  aria-describedby={
                                    rewardError ? "reward-error" : undefined
                                  }
                                  type="text"
                                  inputMode="decimal"
                                  disabled={busy}
                                  value={rewardInput}
                                  onChange={(e) =>
                                    setRewardInput(e.target.value)
                                  }
                                />
                                <Button
                                  disabled={busy}
                                  onClick={() =>
                                    setRewardInput((max / 100).toFixed(2))
                                  }
                                >
                                  Use max
                                </Button>
                              </div>
                            </div>
                          )}
                          {rewardError && (
                            <p
                              id="reward-error"
                              role="alert"
                              className="mt-2 text-sm text-danger"
                            >
                              {rewardError}
                            </p>
                          )}
                        </div>
                        {card > 0 && (
                          <>
                            <div className="payment-label">
                              PAY THE REST WITH
                            </div>
                            <div className="saved-card">
                              <span className="visa">VISA</span>
                              <div>
                                <strong>
                                  Demo card <span>•••• 4242</span>
                                </strong>
                                <small>
                                  Simulated payment · No real charge
                                </small>
                              </div>
                              <Check size={16} />
                            </div>
                          </>
                        )}
                        <div className="checkout-summary">
                          <div>
                            <span>Bill total</span>
                            <span>{money(bill.total)}</span>
                          </div>
                          <div className="green">
                            <span>Plentiful rewards applied</span>
                            <span>−{money(applied)}</span>
                          </div>
                          <div className="pay-total">
                            <strong>Pay by card</strong>
                            <strong>{money(card)}</strong>
                          </div>
                        </div>
                        <div className="earn-note">
                          <Sparkles size={17} />
                          <span>
                            {card === 0 ? (
                              "No card charge or rewards earned."
                            ) : (
                              <>
                                You’ll earn{" "}
                                <strong>
                                  {money(earned)} in reward credit
                                </strong>
                                .
                              </>
                            )}
                          </span>
                        </div>
                        {payError && (
                          <Alert className="payment-error">
                            {payError}
                            {fail && (
                              <Button
                                className="mt-2 bg-surface"
                                onClick={() => {
                                  setFail(false);
                                  setPayError("");
                                }}
                              >
                                Use approved demo card
                              </Button>
                            )}
                          </Alert>
                        )}
                        <Button
                          className="primary pay-button"
                          disabled={busy || !!rewardError}
                          onClick={pay}
                        >
                          {busy ? (
                            <>
                              <LoaderCircle size={18} className="spin" />{" "}
                              Processing payment…
                            </>
                          ) : (
                            <>
                              {card === 0
                                ? "Pay with rewards"
                                : `Pay ${money(card)} by card`}
                              <ArrowRight size={18} />
                            </>
                          )}
                        </Button>
                        <div className="safe-note">
                          <ShieldCheck size={12} /> Demo checkout. No real
                          charge.
                        </div>
                        <details className="demo-options">
                          <summary>Demo options</summary>
                          <label>
                            <Input
                              type="checkbox"
                              checked={fail}
                              onChange={(e) => setFail(e.target.checked)}
                            />{" "}
                            Simulate a declined card
                          </label>
                        </details>
                      </>
                    ) : (
                      <div className="empty-state">
                        <Check size={30} />
                        <h3>You’re all caught up.</h3>
                        <p>This merchant’s bill is already paid.</p>
                        <Button
                          className="primary"
                          onClick={() =>
                            choose(selected === "sunday" ? "form" : "sunday")
                          }
                        >
                          Choose the other merchant <ArrowRight size={16} />
                        </Button>
                      </div>
                    )}
                  </Card>
                </div>
              </>
            ) : view === "Activity" ? (
              <Card as="section" className="panel activity-panel view-enter">
                <div className="section-heading">
                  <h2>Your visits & rewards</h2>
                  <span className="balance-chip">
                    <Gift size={15} />
                    {money(data.balance)} available
                  </span>
                </div>
                {data.transactions.map((t) => (
                  <div className="activity-entry" key={t.id}>
                    <TransactionRow t={t} />
                    <div className="transaction-detail">
                      <span>Bill {t.bill_id}</span>
                      <span>Card {money(t.card)}</span>
                      <span>Rewards used {money(t.rewards)}</span>
                      <details>
                        <summary>Payment reference</summary>
                        <code className="block break-all">{t.id}</code>
                      </details>
                    </div>
                  </div>
                ))}
              </Card>
            ) : (
              <Card as="section" className="panel merchant-panel view-enter">
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">MERCHANT WORKSPACE</span>
                    <h2>Payments at a glance</h2>
                  </div>
                  <NativeSelect
                    aria-label="Select merchant"
                    value={merchant}
                    onChange={(e) => setMerchant(e.target.value)}
                  >
                    {demoMerchants.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="merchant-stats">
                  <div>
                    <span>Confirmed payments</span>
                    <strong>
                      {
                        data.transactions.filter(
                          (t) => t.merchant_id === merchant,
                        ).length
                      }
                    </strong>
                  </div>
                  <div>
                    <span>Total collected</span>
                    <strong>
                      {money(
                        data.transactions
                          .filter((t) => t.merchant_id === merchant)
                          .reduce((s, t) => s + t.total, 0),
                      )}
                    </strong>
                  </div>
                  <div>
                    <span>Open bills</span>
                    <strong>
                      {
                        data.bills.filter(
                          (b) =>
                            b.merchant_id === merchant &&
                            b.status === "pending",
                        ).length
                      }
                    </strong>
                  </div>
                </div>
                <Table>
                  <thead>
                    <tr>
                      <th>Bill / customer</th>
                      <th>Status</th>
                      <th>Total</th>
                      <th>Card</th>
                      <th>Rewards</th>
                      <th>Confirmed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.bills
                      .filter((b) => b.merchant_id === merchant)
                      .map((b) => (
                        <tr key={b.id}>
                          <td>
                            <strong>{b.id}</strong>
                            <small>Alex Morgan</small>
                            {b.payment_id && (
                              <details>
                                <summary>Payment reference</summary>
                                <code className="break-all">
                                  {b.payment_id}
                                </code>
                              </details>
                            )}
                          </td>
                          <td data-label="Status">
                            <span className={"status " + b.status}>
                              {b.status === "paid" ? (
                                <Check size={12} />
                              ) : (
                                <Clock size={12} />
                              )}{" "}
                              {b.status === "paid"
                                ? "Paid"
                                : "Awaiting payment"}
                            </span>
                          </td>
                          <td data-label="Total">{money(b.total)}</td>
                          <td data-label="Card">
                            {b.status === "paid" ? money(b.card) : "—"}
                          </td>
                          <td data-label="Rewards">
                            {b.status === "paid" ? money(b.rewards) : "—"}
                          </td>
                          <td data-label="Confirmed">
                            {b.paid_at
                              ? new Date(b.paid_at).toLocaleString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                  hour: "numeric",
                                  minute: "2-digit",
                                })
                              : "—"}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </Table>
                <p className="refresh-note">
                  <span /> Updates automatically every 5 seconds · Payments are
                  simulated
                </p>
              </Card>
            )}
          </>
        )}
        <footer>
          <a
            className="brand footer-brand"
            href="/"
            aria-label="Plentiful home"
          >
            <Wordmark className="brand-logo" />
          </a>
          <span>More from the neighborhood businesses you love.</span>
          <span className="footer-right">
            Made for your neighborhood <Leaf size={13} />
          </span>
        </footer>
      </main>
    </div>
  );
}
function TransactionRow({ t }: { t: Transaction }) {
  return (
    <div className="transaction-row">
      <div className={"transaction-icon " + t.merchant_id}>
        {t.merchant_id === "sunday" ? (
          <Scissors size={19} />
        ) : (
          <Leaf size={19} />
        )}
      </div>
      <div className="transaction-name">
        <strong>{t.name}</strong>
        <span>
          {new Date(t.created_at).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })}{" "}
          <span>·</span> Payment complete
        </span>
      </div>
      <div className="transaction-money">
        <strong>{money(t.total)}</strong>
        <span>+{money(t.earned)} rewards</span>
      </div>
      <ChevronRight size={15} />
    </div>
  );
}
