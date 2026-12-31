import { CommerceError, validateMoney } from "./commerce.ts";
export const exchangeRateSource =
  "https://api.coinbase.com/v2/exchange-rates?currency=USD";
export async function fetchCheckoutQuote(cents: number) {
  try {
    const response = await fetch(exchangeRateSource, {
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error("Exchange rate unavailable");
    const value = (await response.json()) as {
      data?: { currency?: unknown; rates?: { ZAR?: unknown } };
    };
    const rate = value.data?.rates?.ZAR;
    if (
      value.data?.currency !== "USD" ||
      typeof rate !== "string" ||
      !/^\d{1,5}(\.\d{1,18})?$/.test(rate)
    )
      throw new Error("Invalid exchange rate");
    const [whole, fraction = ""] = rate.split(".");
    const denominator = 10n ** BigInt(fraction.length);
    const numerator = BigInt(whole + fraction);
    const amountMinor = Number(
      (BigInt(cents) * numerator + denominator / 2n) / denominator,
    );
    validateMoney({ amountMinor, currency: "ZAR" });
    const receivedAt = new Date();
    return {
      baseAmountMinor: cents,
      baseCurrency: "USD",
      amountMinor,
      currency: "ZAR",
      rate: Number(rate),
      source: exchangeRateSource,
      receivedAt: receivedAt.toISOString(),
      expiresAt: new Date(receivedAt.getTime() + 5 * 60_000).toISOString(),
    };
  } catch {
    throw new CommerceError(
      503,
      "quote_unavailable",
      "A current rand quote is unavailable. Please try again; no payment has been created.",
    );
  }
}
