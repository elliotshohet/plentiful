"use client";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import {
  UserRound,
  Store,
  ShieldCheck,
  LogIn,
  LogOut,
  CreditCard,
  ReceiptText,
  Wallet,
  Save,
  Settings2,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  accountBalance,
  mockSessionKey,
  type MockAccount,
  type Purchase,
  type Bill,
} from "@/lib/contracts";
import { RecordBrowser } from "@/components/ui/record-browser";
import { invalidateAccount } from "@/lib/use-account";
import { useQueryState } from "@/lib/use-query-state";
import { api } from "@/lib/api-client";

import { money, field } from "@/lib/format";
export function AccountPanel({
  account,
  onChange,
  onClose,
  onReceipt,
  page = false,
  onBill,
  adminLogin = false,
  initialEmail,
}: {
  adminLogin?: boolean;
  initialEmail?: string;
  account: MockAccount | null;
  onChange: (a: MockAccount | null) => void;
  onClose: () => void;
  onReceipt: (p: Purchase) => void;
  page?: boolean;
  onBill?: (bill: Bill) => void;
}) {
  const [tab, setTab] = useQueryState("section", "Orders", [
    "Orders",
    "Profile",
    "Settings",
    "Wallet",
  ]);
  const [email, setEmail] = useState(
    initialEmail ?? (adminLogin ? "admin@example.test" : "alex@example.test"),
  );
  const [code, setCode] = useState("00000");
  const [identity, setIdentity] = useState(
    adminLogin
      ? "admin"
      : initialEmail === "merchant@example.test"
        ? "merchant"
        : "user",
  );
  const [codeRequested, setCodeRequested] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [hasArchive, setHasArchive] = useState(false);
  useEffect(() => {
    try {
      setHasArchive(Boolean(localStorage.getItem("plentiful-accounts-v2")));
    } catch {}
  }, []);
  async function importArchive() {
    setSaving(true);
    try {
      const original = localStorage.getItem("plentiful-accounts-v2");
      if (!original)
        throw new Error("No earlier browser account archive was found.");
      const imported = await api<{
        imported: string[];
        accounts: { name: string; email: string }[];
      }>("/api/accounts/import", { method: "POST", body: original });
      setNotice(
        "Imported accounts: " +
          imported.accounts
            .map((a) => a.name + " (" + a.email + ")")
            .join(", ") +
          ". Sign out and use an imported email to open that account.",
      );
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  const [saving, setSaving] = useState(false);
  const [settingDraft, setSettingDraft] = useState(account?.preferences ?? {});
  useEffect(() => {
    setSettingDraft(account?.preferences ?? {});
  }, [account?.id, account?.preferences]);
  async function update(
    patch: Partial<
      Pick<
        MockAccount,
        "name" | "email" | "avatar" | "defaultCard" | "preferences"
      >
    >,
  ) {
    if (!account) return;
    setSaving(true);
    setNotice("");
    invalidateAccount();
    try {
      const updated = await api<MockAccount>("/api/accounts/" + account.id, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (localStorage.getItem(mockSessionKey) === updated.id)
        onChange(updated);
      setError("");
      setNotice("Changes saved.");
    } catch (e) {
      setError((e as Error).message);
      setSettingDraft(account.preferences);
      setNotice("Changes were not saved. Check your connection and retry.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <AccountFrame
      page={page}
      title={
        account
          ? "Your Plentiful account"
          : adminLogin
            ? "Admin sign in"
            : "Welcome to Plentiful"
      }
      description={
        adminLogin
          ? "Sign in to manage marketplace activity and payments."
          : account
            ? "Your purchases, rewards, and account details, all in one place."
            : "Sign in to use your rewards and complete your purchase."
      }
      onClose={onClose}
    >
      {!account ? (
        <form
          className="grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              if (!codeRequested) {
                const response = await authClient.emailOtp.sendVerificationOtp({
                  email: email.trim().toLowerCase(),
                  type: "sign-in",
                });
                if (response.error)
                  throw new Error(
                    response.error.message ??
                      "Could not prepare a sign-in code. Retry.",
                  );
                setCodeRequested(true);
                setCode("00000");
              } else {
                const response = await authClient.signIn.emailOtp({
                  email: email.trim().toLowerCase(),
                  otp: code,
                });
                if (response.error)
                  throw new Error(
                    response.error.message ??
                      "That code is invalid or expired. Try again.",
                  );
                invalidateAccount();
                const result = await api<{ account: MockAccount | null }>(
                  "/api/session",
                );
                if (!result.account)
                  throw new Error("Your session could not be loaded. Retry.");
                onChange(result.account);
              }
              setError("");
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setSaving(false);
            }
          }}
        >
          <div
            role="group"
            aria-label="Choose account"
            className="grid grid-cols-3 gap-2"
          >
            {[
              {
                id: "user",
                label: "User",
                email: "alex@example.test",
                icon: UserRound,
              },
              {
                id: "merchant",
                label: "Merchant",
                email: "merchant@example.test",
                icon: Store,
              },
              {
                id: "admin",
                label: "Admin",
                email: "admin@example.test",
                icon: ShieldCheck,
              },
            ].map(({ id, label, email: address, icon: Icon }) => (
              <Button
                type="button"
                key={id}
                aria-pressed={identity === id}
                className={
                  "flex-col border px-2 py-3 " +
                  (identity === id
                    ? "border-accent bg-tint text-accent"
                    : "border-edge")
                }
                disabled={saving}
                onClick={() => {
                  setIdentity(id);
                  setEmail(address);
                  setCode("00000");
                  setCodeRequested(false);
                  setError("");
                }}
              >
                <Icon size={18} aria-hidden="true" />
                {label}
              </Button>
            ))}
          </div>
          {!codeRequested ? (
            <label className="grid gap-1">
              Email address
              <Input
                type="email"
                autoComplete="email"
                required
                className={field}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          ) : (
            <>
              <p className="text-sm text-muted">
                Continue as <strong className="break-all">{email}</strong>.
              </p>
              <label className="grid gap-1">
                Verification code
                <Input
                  autoFocus
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{5}"
                  maxLength={5}
                  required
                  className={field + " tracking-[.35em] text-center text-xl"}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                />
              </label>
              <p role="status" className="rounded-lg bg-tint p-3 text-sm">
                Use <strong className="font-mono">00000</strong> to continue. No
                email is sent.
              </p>
              <Button
                type="button"
                disabled={saving}
                onClick={() => {
                  setCodeRequested(false);
                  setCode("00000");
                  setError("");
                }}
              >
                Change email or request a new code
              </Button>
            </>
          )}
          <Button disabled={saving} className="market-primary" type="submit">
            <LogIn size={17} />
            {saving
              ? "Please wait…"
              : codeRequested
                ? "Verify & continue"
                : "Continue with email"}
          </Button>
        </form>
      ) : (
        <>
          {hasArchive && (
            <div className="mb-4 rounded-lg bg-tint p-3 text-sm">
              <p>
                Saved accounts from an earlier version can be imported without
                combining reward balances.
              </p>
              <Button disabled={saving} onClick={() => void importArchive()}>
                Import saved accounts
              </Button>
            </div>
          )}
          <nav className="mb-4 flex flex-wrap gap-2">
            {[
              { name: "Wallet", icon: Wallet },
              { name: "Orders", icon: ReceiptText },
              { name: "Settings", icon: Settings2 },
              { name: "Profile", icon: UserRound },
            ].map(({ name, icon: Icon }) => (
              <Button
                key={name}
                className={
                  tab === name ? "category-pill active" : "category-pill"
                }
                aria-pressed={tab === name}
                onClick={() => {
                  setTab(name);
                  setNotice("");
                  setError("");
                }}
              >
                <Icon size={16} />
                {name}
              </Button>
            ))}
          </nav>
          {tab === "Profile" ? (
            <form
              className="grid gap-3"
              key={account.id}
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                const name = String(data.get("name")).trim();
                if (!name) {
                  setError("Enter a display name.");
                  return;
                }
                update({
                  name,
                  email: String(data.get("email")).trim().toLowerCase(),
                  avatar: String(data.get("avatar")),
                });
              }}
            >
              <label className="grid gap-1">
                Display name
                <Input
                  aria-describedby={error ? "account-error" : undefined}
                  name="name"
                  defaultValue={account.name}
                  required
                  maxLength={60}
                  className={field}
                />
              </label>
              <label className="grid gap-1">
                Email
                <Input
                  aria-describedby={error ? "account-error" : undefined}
                  name="email"
                  type="email"
                  defaultValue={account.email}
                  required
                  className={field}
                />
              </label>
              <label className="grid gap-1">
                Avatar
                <NativeSelect
                  disabled={saving}
                  aria-label="Avatar"
                  name="avatar"
                  defaultValue={account.avatar}
                  className={field}
                >
                  {["🌿", "🌊", "🌻", "🌙", "🍊"].map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </NativeSelect>
              </label>
              <p className="text-xs text-muted">
                Use the updated email for your next sign-in.
              </p>
              <Button
                type="submit"
                disabled={saving}
                className="market-primary"
              >
                <Save size={16} />
                Save profile
              </Button>
            </form>
          ) : tab === "Wallet" ? (
            <div className="grid gap-4">
              <div className="rounded-xl bg-tint p-4">
                <p className="text-sm">Available reward credit</p>
                <strong className="text-3xl">
                  {money(accountBalance(account))}
                </strong>
                <p className="mt-2 text-sm">
                  Earn 30% on card-funded purchases. Use credit across
                  participating stores.
                </p>
              </div>
              <label className="grid gap-2">
                <span className="flex items-center gap-2">
                  <CreditCard size={17} />
                  Default card
                </span>
                <NativeSelect
                  disabled={saving}
                  aria-label="Default card"
                  className={field}
                  value={account.defaultCard}
                  onChange={(e) => update({ defaultCard: e.target.value })}
                >
                  {account.cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} •••• {c.last4}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <p className="text-xs text-muted">
                Choose the saved card to use at checkout.
              </p>
              <p className="text-sm">
                Opening credit {money(account.openingCredit)} · Earned{" "}
                {money(account.summary.earned)} · Used{" "}
                {money(account.summary.redeemed)}
              </p>
              <details>
                <summary>Reward credit history</summary>
                <RecordBrowser<{
                  id: string;
                  kind: string;
                  amount: number;
                  date: string;
                }>
                  kind="ledger"
                  title="Credit history"
                  customer={account.id}
                  render={(l) => (
                    <p key={l.id} className="border-b border-edge py-3">
                      {l.kind} · {money(l.amount)}
                      <br />
                      <small>{new Date(l.date).toLocaleString()}</small>
                    </p>
                  )}
                />
              </details>
            </div>
          ) : tab === "Settings" ? (
            <section className="grid gap-4">
              <h2 className="text-xl font-semibold">Account settings</h2>
              <p className="text-sm text-muted">
                Keep your account preferences up to date.
              </p>
              <label className="flex min-h-11 items-center gap-3 rounded-lg border border-edge p-3">
                <Input
                  type="checkbox"
                  disabled={saving}
                  checked={settingDraft.autoCredit ?? false}
                  onChange={(e) => {
                    setSettingDraft({
                      ...settingDraft,
                      autoCredit: e.target.checked,
                    });
                    void update({
                      preferences: { autoCredit: e.target.checked },
                    });
                  }}
                />
                Apply available reward credit by default at checkout
              </label>
              <label className="flex min-h-11 items-center gap-3 rounded-lg border border-edge p-3">
                <Input
                  type="checkbox"
                  disabled={saving}
                  checked={settingDraft.localUpdates ?? false}
                  onChange={(e) => {
                    setSettingDraft({
                      ...settingDraft,
                      localUpdates: e.target.checked,
                    });
                    void update({
                      preferences: { localUpdates: e.target.checked },
                    });
                  }}
                />
                Local shop updates
              </label>
              <p className="text-xs text-muted">
                No messages are sent. Signing out keeps your saved orders and
                profile.
              </p>
            </section>
          ) : (
            <div className="grid gap-3">
              {onBill && (
                <details>
                  <summary>Existing bills and draft quotes</summary>
                  <RecordBrowser<Bill>
                    kind="bills"
                    title="Bills"
                    customer={account.id}
                    render={(b) => (
                      <div
                        key={b.id}
                        className="offer-option flex flex-wrap justify-between gap-2"
                      >
                        <span>
                          {b.merchant} · {b.item}
                          <br />
                          <small>
                            {b.status} · {money(b.total)}
                          </small>
                        </span>
                        {["draft", "pending"].includes(b.status) && (
                          <Button
                            className="border border-edge"
                            onClick={() => onBill(b)}
                          >
                            Review bill
                          </Button>
                        )}
                      </div>
                    )}
                  />
                </details>
              )}
              <h2 className="text-xl font-semibold">Past orders</h2>
              <RecordBrowser<Purchase>
                kind="payments"
                title="Orders"
                customer={account.id}
                render={(p) => (
                  <Button
                    key={p.id}
                    className="offer-option flex-wrap"
                    onClick={() => onReceipt(p)}
                  >
                    <span>
                      <strong>{p.merchant}</strong>
                      <br />
                      {p.quantity} × {p.item}
                      <br />
                      <small>
                        {new Date(p.date).toLocaleDateString()} · Paid{" "}
                        {money(p.total)}
                      </small>
                    </span>
                    <span>
                      +{money(p.earned)}
                      <br />
                      <small>View receipt</small>
                    </span>
                  </Button>
                )}
              />
              <details>
                <summary>Payment attempts</summary>
                <RecordBrowser<MockAccount["attempts"][number]>
                  kind="attempts"
                  title="Attempts"
                  customer={account.id}
                  render={(a) => (
                    <p key={a.id} className="border-b border-edge py-3">
                      {a.merchant} · {money(a.total)} · {a.outcome}
                      <br />
                      <small>{a.id}</small>
                    </p>
                  )}
                />
              </details>
            </div>
          )}
          <Button
            disabled={saving}
            className="mt-5 w-full border border-edge"
            onClick={() => onChange(null)}
          >
            <LogOut size={16} />
            Sign out
          </Button>
        </>
      )}
      {error && (
        <p id="account-error" role="alert" className="mt-3 text-danger">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-3 text-sm text-accent">
          {notice}
        </p>
      )}
    </AccountFrame>
  );
}

function AccountFrame({
  page,
  title,
  description,
  onClose,
  children,
}: {
  page: boolean;
  title: string;
  description: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!page)
    return (
      <Modal title={title} description={description} onClose={onClose}>
        {children}
      </Modal>
    );
  return (
    <section className="rounded-2xl border border-edge bg-surface p-5 sm:p-8">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="mb-6 mt-2 text-sm text-muted">{description}</p>
      {children}
    </section>
  );
}
