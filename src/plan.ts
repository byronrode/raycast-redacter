export const PRODUCT_NAME = "Cloakshot";
export const FREE_DAILY_REDACTIONS = 5;
export const FREE_PDF_PAGE_LIMIT = 3;
export const WEBSITE_URL = "https://cloakshot.app";

export const TEST_URL = "https://cloakshot-yoco-test.rodehouse.workers.dev";
export const PRODUCTION_LAUNCH: number | null = null;
export const NORMAL_CENTS = 9999;
const LAUNCH_CENTS = 999;
const WINDOW_MS = 48 * 60 * 60 * 1000;

export function dollars(cents: number) {
  return "$" + (cents / 100).toFixed(2);
}
export const normalLabel = dollars(NORMAL_CENTS) + " once-off";

export function priceCents(now: number, launch: number | null) {
  return launch !== null && now >= launch && now < launch + WINDOW_MS
    ? LAUNCH_CENTS
    : NORMAL_CENTS;
}

// Only the server selects a price. Clients use the remaining duration to refresh.
export function offer(now: number, launch: number | null) {
  const cents = priceCents(now, launch);
  const price = dollars(cents);
  if (launch === null || cents === NORMAL_CENTS)
    return { cents, price, label: normalLabel, detail: "", remainingMs: 0 };
  const end = launch + WINDOW_MS;
  const deadline = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Johannesburg",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(end);
  const detail = `48-hour launch price. Normally ${dollars(NORMAL_CENTS)}. Ends ${deadline} SAST.`;
  return {
    cents,
    price,
    label: price + " once-off · " + detail,
    detail,
    remainingMs: end - now,
  };
}
