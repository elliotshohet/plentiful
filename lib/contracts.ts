export const demoPassword = "plentiful-demo";
export const mockSessionKey = "plentiful-session-v2";
export const demoCards = [
  { id: "everyday", label: "Everyday demo card", last4: "4242" },
  { id: "weekend", label: "Weekend demo card", last4: "1881" },
];
export type Purchase = {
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
  id: string;
  name: string;
  email: string;
  avatar: string;
  balance: number;
  openingCredit: number;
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
