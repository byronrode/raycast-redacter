import { offer, TEST_URL } from "../src/plan";
import { CommerceError } from "./commerce";
import { fetchCheckoutQuote } from "./pricing";
import { reference } from "./proof";
import type { yocoProvider } from "./yoco";

export async function buy(
  provider: NonNullable<ReturnType<typeof yocoProvider>>,
  key: string,
  launch: number,
  displayed: string,
) {
  const initial = offer(Date.now(), launch);
  const changed = () =>
    new CommerceError(409, "price_changed", "Reload the current price.");
  if (displayed !== String(initial.cents)) throw changed();
  const quote = await fetchCheckoutQuote(initial.cents);
  const now = Date.now();
  const current = offer(now, launch);
  if (current.cents !== initial.cents) throw changed();
  const id = reference(quote.amountMinor, key, current.cents, now);
  // Yoco requires expiry at least 30 minutes from receipt.
  const offerExpiry = current.remainingMs
    ? new Date(now + Math.max(current.remainingMs, 31 * 60_000)).toISOString()
    : undefined;
  const order = await provider.checkout(
    { id },
    { ...quote, offerExpiry },
    TEST_URL + "/checkout",
  );
  return { order, id, quote };
}
