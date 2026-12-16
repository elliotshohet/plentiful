import { AppError } from "./http";
export function safeCents(value: string | number): number {
  const exact = BigInt(value);
  if (
    exact > BigInt(Number.MAX_SAFE_INTEGER) ||
    exact < BigInt(Number.MIN_SAFE_INTEGER)
  )
    throw new AppError(
      503,
      "AMOUNT_RANGE",
      "This aggregate exceeds the supported demo amount range.",
    );
  return Number(exact);
}
