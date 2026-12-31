import assert from "node:assert/strict";
import test from "node:test";
import { PREVIEW_LAUNCH, priceCents, PRODUCTION_LAUNCH } from "./plan";

test("the launch discount applies for exactly seven days", () => {
  const end = Date.parse("2027-01-07T00:00:00+02:00");
  assert.equal(priceCents(PREVIEW_LAUNCH - 1), 1999);
  assert.equal(priceCents(PREVIEW_LAUNCH), 999);
  assert.equal(priceCents(end - 1), 999);
  assert.equal(priceCents(end), 1999);
  assert.equal(priceCents(PREVIEW_LAUNCH, PRODUCTION_LAUNCH), 1999);
});
