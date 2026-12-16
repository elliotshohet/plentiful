import { test } from "node:test";
import assert from "node:assert/strict";
import { calculatePayment } from "../lib/rewards";

test("earns 30% only on card-funded cents", () => {
  assert.deepEqual(calculatePayment(10000, 2000, 4200), {
    card: 8000,
    rewards: 2000,
    earned: 2400,
  });
});
test("full reward funding earns zero", () => {
  assert.deepEqual(calculatePayment(2500, 2500, 4200), {
    card: 0,
    rewards: 2500,
    earned: 0,
  });
});
test("rounds fractional rewards down to cents, including small card payments", () => {
  assert.equal(calculatePayment(1001, 0, 0).earned, 300);
  assert.equal(calculatePayment(3, 0, 0).earned, 0);
  assert.equal(calculatePayment(4, 0, 0).earned, 1);
});
test("rejects invalid money, overspending, and empty bills", () => {
  for (const rewards of [-1, 4201, 10001, 1.1, NaN, Infinity])
    assert.throws(() => calculatePayment(10000, rewards, 4200));
  for (const total of [0, -1, 0.1, NaN, Infinity])
    assert.throws(() => calculatePayment(total, 0, 0));
});
test("keeps exact floor arithmetic for every supported safe integer", () => {
  const total = Number.MAX_SAFE_INTEGER;
  assert.equal(
    calculatePayment(total, 0, 0).earned,
    Number((BigInt(total) * 30n) / 100n),
  );
});
