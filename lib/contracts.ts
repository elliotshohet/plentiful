export const demoPassword = "plentiful-demo";
export const mockSessionKey = "plentiful-session-v2";
export const demoCards = [
  { id: "everyday", label: "Everyday card", last4: "4242" },
  { id: "weekend", label: "Weekend card", last4: "1881" },
];
export type Purchase = {
  currency?: "USD";
  id: string;
  billId: string;
  merchantId: string;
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
export type MockAccount = {
  role: import("./demo-roles").DemoRole;
  merchantId: string | null;
  id: string;
  name: string;
  email: string;
  avatar: string;
  balance: number;
  openingCredit: number;
  summary: { earned: number; redeemed: number; orders: number };
  cards: typeof demoCards;
  defaultCard: string;
  preferences: { autoCredit?: boolean; localUpdates?: boolean };
  purchases: Purchase[];
  pendingBills: Bill[];
  attempts: {
    id: string;
    billId: string;
    merchant: string;
    date: string;
    total: number;
    outcome: string;
  }[];
};
export type Bill = {
  id: string;
  merchantId: string;
  merchant: string;
  item: string;
  quantity: number;
  total: number;
  status: string;
  customerId: string;
};
export function accountBalance(account: MockAccount) {
  return account.balance;
}

export type AdminData = {
  totals: {
    payments: number;
    customers: number;
    gross: number;
    card: number;
    redeemed: number;
    earned: number;
    outstandingCredit: number;
    pendingBills: number;
    declinedAttempts: number;
  };
  customers: {
    id: string;
    name: string;
    email: string;
    avatar: string;
    balance: number;
    orders: number;
    spent: number;
  }[];
  merchants: {
    id: string;
    name: string;
    category: string;
    orders: number;
    gross: number;
    pending: number;
  }[];
  payments: (Purchase & { customer: string; customerId: string })[];
  attempts: {
    id: string;
    billId: string;
    customer: string;
    merchant: string;
    date: string;
    total: number;
    outcome: string;
  }[];
  ledger: {
    id: string;
    customer: string;
    paymentId: string | null;
    kind: string;
    amount: number;
    date: string;
  }[];
  issues: {
    invalidPayments: { id: string; bill_id: string }[];
    negativeBalances: { customer_id: string; balance: string }[];
  };
};
