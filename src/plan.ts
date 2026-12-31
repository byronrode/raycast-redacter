export const PRODUCT_NAME = "Cloakshot";
export const FREE_DAILY_REDACTIONS = 5;
export const FREE_PDF_PAGE_LIMIT = 3;
export const WEBSITE_URL = "https://cloakshot.app";

export const PREVIEW_LAUNCH = Date.parse("2026-12-31T00:00:00+02:00");
export const PRODUCTION_LAUNCH: number | null = null;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function priceCents(
  now = Date.now(),
  launch: number | null = PREVIEW_LAUNCH,
) {
  return launch !== null && now >= launch && now < launch + WEEK_MS
    ? 999
    : 1999;
}

export function priceLabel(isDevelopment: boolean) {
  const cents = priceCents(
    Date.now(),
    isDevelopment ? PREVIEW_LAUNCH : PRODUCTION_LAUNCH,
  );
  return `$${(cents / 100).toFixed(2)} once-off`;
}
