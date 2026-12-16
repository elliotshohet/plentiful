"use client";
import { useEffect, useState } from "react";
import {
  UserRound,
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
  demoPassword,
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
}: {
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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
      await api("/api/accounts/import", { method: "POST", body: original });
      setChoices(await api<typeof choices>("/api/accounts"));
      setNotice(
        "Archive imported as separate demo accounts. Choose an imported account below to sign in.",
      );
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  const [choices, setChoices] = useState<
    Pick<MockAccount, "id" | "name" | "email" | "avatar">[]
  >([]);
  const [saving, setSaving] = useState(false);
  const [settingDraft, setSettingDraft] = useState(account?.preferences ?? {});
  useEffect(() => {
    setSettingDraft(account?.preferences ?? {});
  }, [account?.id, account?.preferences]);
  useEffect(() => {
    api<typeof choices>("/api/accounts")
      .then(setChoices)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (account) return;
    const persona = new URLSearchParams(location.search).get("persona");
    const choice = choices.find((c) => c.id === persona);
    if (choice) {
      setEmail(choice.email);
      setPassword(demoPassword);
    }
  }, [choices, account?.id]);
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
      title={account ? "Your Plentiful account" : "Sign in to the demo"}
      description="Fictional accounts and cards. All payments are simulated. Account and financial records are saved in PostgreSQL."
      onClose={onClose}
    >
      {!account ? (
        <form
          className="grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              const found = await api<MockAccount>("/api/accounts", {
                method: "POST",
                body: JSON.stringify({ email, password }),
              });
              onChange(found);
              setError("");
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setSaving(false);
            }
          }}
        >
          {hasArchive && (
            <div className="rounded-lg bg-tint p-3 text-sm">
              <p>
                Earlier browser-only demo accounts were found. Import them as
                separate accounts to preserve their orders and credit without
                combining balances.
              </p>
              <Button
                type="button"
                disabled={saving}
                onClick={() => void importArchive()}
              >
                Import earlier demo accounts
              </Button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            {choices.map((a) => (
              <Button
                key={a.id}
                className="offer-option"
                onClick={() => {
                  setEmail(a.email);
                  setPassword(demoPassword);
                }}
                type="button"
              >
                {a.avatar} {a.name}
              </Button>
            ))}
          </div>
          <label className="grid gap-1">
            Demo email
            <Input
              type="email"
              required
              className={field}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="grid gap-1">
            Demo password
            <Input
              type="password"
              required
              className={field}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <p className="text-xs text-muted">
            Password for both accounts: plentiful-demo
          </p>
          <Button disabled={saving} className="market-primary" type="submit">
            <LogIn size={17} />
            Sign in
          </Button>
        </form>
      ) : (
        <>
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
                Use the updated email for your next demo sign-in.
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
                  Earn 30% on card-funded purchases. Use credit across all demo
                  stores.
                </p>
              </div>
              <label className="grid gap-2">
                <span className="flex items-center gap-2">
                  <CreditCard size={17} />
                  Default demo card
                </span>
                <NativeSelect
                  disabled={saving}
                  aria-label="Default demo card"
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
                Both saved cards are fictional. No card details are collected.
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
                Preferences are saved for this demo account.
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
                Local shop updates (demo preference)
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
