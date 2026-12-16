export function calculatePayment(
  total: number,
  rewards: number,
  balance: number,
) {
  if (
    ![total, rewards, balance].every(Number.isSafeInteger) ||
    total <= 0 ||
    rewards < 0 ||
    rewards > total ||
    rewards > balance
  )
    throw new Error(
      "Choose a reward amount within your available balance and bill total.",
    );
  const card = total - rewards;
  return { card, rewards, earned: Number((BigInt(card) * 30n) / 100n) };
}
