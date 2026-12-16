export const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const field =
  "min-h-11 w-full rounded-lg border border-control bg-surface px-3";
