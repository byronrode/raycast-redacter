import assert from "node:assert/strict";
import test from "node:test";
import { offer, priceCents, PRODUCTION_LAUNCH } from "./plan";

test("the launch discount runs for exactly 48 hours on the server", () => {
  const start = Date.parse("2026-12-31T11:15:00+02:00");
  const end = Date.parse("2027-01-02T11:15:00+02:00");
  assert.equal(priceCents(start - 1, start), 9999);
  assert.equal(priceCents(start, start), 999);
  assert.equal(priceCents(end - 1, start), 999);
  assert.equal(priceCents(end, start), 9999);
  assert.equal(priceCents(start, PRODUCTION_LAUNCH), 9999);
  assert.match(
    offer(start, start).label,
    /\$9\.99.*48-hour launch.*\$99\.99.*2 Jan 2027.*11:15:00 SAST/,
  );
  assert.equal(offer(end - 1, start).remainingMs, 1);
  assert.equal(offer(end, start).label, "$99.99 once-off");
});
