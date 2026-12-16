import { calculatePayment } from "./rewards";

export const mockAccountsKey = "plentiful-accounts-v2";
export const mockSessionKey = "plentiful-session-v2";
export const demoPassword = "plentiful-demo";
export type DemoCard = { id: string; label: string; last4: string };
export type Purchase = {
  id: string;
  merchant: string;
  date: string;
  item: string;
  quantity: number;
  total: number;
  card: number;
  rewards: number;
  earned: number;
  cardLabel: string;
};
export type Attempt = {
  id: string;
  merchant: string;
  date: string;
  total: number;
  outcome: "declined" | "paid";
};
export type MockAccount = {
  id: string;
  name: string;
  email: string;
  avatar: string;
  openingCredit: number;
  cards: DemoCard[];
  defaultCard: string;
  preferences?: { autoCredit?: boolean; localUpdates?: boolean };
  purchases: Purchase[];
  attempts: Attempt[];
};
export function initialAccounts(): MockAccount[] {
  return [
    {
      id: "alex",
      name: "Alex Morgan",
      email: "alex@example.test",
      avatar: "🌿",
      openingCredit: 1860,
    },
    {
      id: "jordan",
      name: "Jordan Lee",
      email: "jordan@example.test",
      avatar: "🌊",
      openingCredit: 1260,
    },
  ].map((a, index) => ({
    ...a,
    defaultCard: "everyday",
    cards: [
      { id: "everyday", label: "Everyday demo card", last4: "4242" },
      { id: "weekend", label: "Weekend demo card", last4: "1881" },
    ],
    attempts: [],
    purchases: [
      {
        id: "seed-" + a.id,
        merchant: "Juniper Hair Co.",
        item: "Cut & blowout",
        quantity: 1,
        date: "2026-12-12T18:00:00.000Z",
        total: 7800,
        card: 7800,
        rewards: 0,
        earned: 2340,
        cardLabel: "Everyday demo card •••• 4242",
      },
    ],
  }));
}
export function accountBalance(account: MockAccount) {
  return account.purchases.reduce(
    (sum, p) => sum + p.earned - p.rewards,
    account.openingCredit,
  );
}
export function readAccounts(): MockAccount[] {
  const stored = localStorage.getItem(mockAccountsKey);
  if (!stored) {
    const accounts = initialAccounts();
    localStorage.setItem(mockAccountsKey, JSON.stringify(accounts));
    return accounts;
  }
  return JSON.parse(stored);
}
export function saveAccount(account: MockAccount) {
  const accounts = readAccounts();
  if (
    accounts.some(
      (a) =>
        a.id !== account.id &&
        a.email.toLowerCase() === account.email.toLowerCase(),
    )
  )
    throw new Error("This email is already used by another demo account.");
  localStorage.setItem(
    mockAccountsKey,
    JSON.stringify(accounts.map((a) => (a.id === account.id ? account : a))),
  );
}
export function recordPurchase(
  account: MockAccount,
  purchase: Omit<Purchase, "card" | "earned">,
) {
  const existing = account.purchases.find((p) => p.id === purchase.id);
  if (existing) return account;
  const calculated = calculatePayment(
    purchase.total,
    purchase.rewards,
    accountBalance(account),
  );
  return {
    ...account,
    purchases: [{ ...purchase, ...calculated }, ...account.purchases],
  };
}
