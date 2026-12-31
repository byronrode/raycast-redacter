type Money = { amountMinor: number; currency: string };
export class CommerceError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function validateMoney(value: Money): Money {
  if (
    !Number.isSafeInteger(value.amountMinor) ||
    value.amountMinor < 200 ||
    value.amountMinor > 100_000_000_000 ||
    value.currency !== "ZAR"
  ) {
    throw new CommerceError(
      400,
      "invalid_money",
      "Money must use a positive integer amount in a supported currency.",
    );
  }
  return value;
}
