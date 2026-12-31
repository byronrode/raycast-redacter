import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { yocoProvider, verifyYocoSignature } from "./yoco.ts";
const key = "sk_test_regression_only";
const secret = `whsec_${Buffer.from("regression-signing-secret-not-a-provider-credential").toString("base64")}`;
const env = { YOCO_SECRET_KEY: key, YOCO_WEBHOOK_SECRET: secret };
const plan = {
  id: "series-01-zar",
  seriesId: "series-01",
  title: "Test",
  currency: "ZAR",
  amountMinor: 330344,
};

function signed(
  raw: Buffer,
  timestamp = String(Math.floor(Date.now() / 1000)),
  id = "msg_regression",
) {
  return {
    headers: { id, timestamp },
    signature: `v1,${createHmac(
      "sha256",
      Buffer.from(secret.slice(6), "base64"),
    )
      .update(`${id}.${timestamp}.`)
      .update(raw)
      .digest("base64")}`,
  };
}
test("Yoco verifies raw bytes, all signed headers, rotating signatures and three-minute replay bounds", () => {
  const raw = Buffer.from('{"payment":"fixture"}');
  const now = Date.now();
  const { signature, headers } = signed(raw);
  assert.doesNotThrow(() =>
    verifyYocoSignature(raw, signature, headers, secret, now),
  );
  assert.doesNotThrow(() =>
    verifyYocoSignature(raw, `v1,bad ${signature}`, headers, secret, now),
  );
  assert.throws(
    () =>
      verifyYocoSignature(
        Buffer.from('{"payment": "fixture"}'),
        signature,
        headers,
        secret,
        now,
      ),
    /signature/,
  );
  assert.throws(
    () =>
      verifyYocoSignature(
        raw,
        signature,
        { ...headers, id: "msg_other" },
        secret,
        now,
      ),
    /signature/,
  );
  for (const offset of [-181, 181]) {
    const expired = signed(raw, String(Math.floor(now / 1000) + offset));
    assert.throws(
      () =>
        verifyYocoSignature(
          raw,
          expired.signature,
          expired.headers,
          secret,
          now,
        ),
      /timestamp/,
    );
  }
  for (const bad of [undefined, "", "v1,x", "v2,abcdef", "v1,@@@@", "v1,a,b"])
    assert.throws(
      () => verifyYocoSignature(raw, bad, headers, secret, now),
      /signature/,
    );
  assert.throws(
    () => verifyYocoSignature(raw, signature, { id: headers.id }, secret),
    /signature/,
  );
});

test("Yoco payment parser validates test mode, integer ZAR amount and checkout binding before normalization", async () => {
  const parse = async (
    overrides: Record<string, unknown> = {},
    type = "payment.succeeded",
  ) => {
    const raw = Buffer.from(
      JSON.stringify({
        id: "evt_fixture",
        type,
        payload: {
          id: "p_fixture",
          type: "payment",
          status: "succeeded",
          mode: "test",
          amount: plan.amountMinor,
          currency: "ZAR",
          metadata: { checkoutId: "ch_fixture" },
          ...overrides,
        },
      }),
    );
    const { signature, headers } = signed(raw);
    return yocoProvider(env, "test")!.webhook(raw, signature, headers);
  };
  const event = await parse();
  assert.equal(event?.status, "paid");
  assert.equal(event?.providerCheckoutId, "ch_fixture");
  for (const invalid of [
    { mode: "live" },
    { amount: 2.5 },
    { currency: "USD" },
    { metadata: {} },
    { type: "refund" },
    { status: "processing" },
  ])
    await assert.rejects(parse(invalid));
  assert.equal(
    (await parse({ status: "failed" }, "payment.failed"))?.status,
    "pending",
  );
  assert.equal(
    (await parse({ type: "refund" }, "refund.succeeded"))?.status,
    "refunded",
  );
  assert.equal(await parse({}, "refund.failed"), null);
});

import { fetchCheckoutQuote } from "./pricing";
import { reference, fulfil } from "./proof";
import { readFileSync } from "node:fs";
import { parseExtensionLicense } from "../src/extension-license";
import { parseLicenseKey } from "../src/license";
import { TEST_PUBLIC_KEY } from "../src/test-public";

test("quote rounds a high precision Coinbase rate in cents", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      data: { currency: "USD", rates: { ZAR: "18.053957666666666" } },
    }),
  );
  assert.equal((await fetchCheckoutQuote(999)).amountMinor, 18036);
});
test(
  "verified test receipt is stable across retries and cannot unlock a release",
  { skip: !process.env.CLOAKSHOT_KEY_FILE },
  () => {
    const signing = readFileSync(process.env.CLOAKSHOT_KEY_FILE!).toString(
      "base64",
    );
    const ref = reference(plan.amountMinor, signing);
    const checkout = {
      id: "ch_fixture",
      paymentId: "p_fixture",
      clientReferenceId: ref,
      processingMode: "test",
      metadata: { order_id: ref, product: "cloakshot-pro" },
      amount: plan.amountMinor,
      currency: "ZAR",
      status: "completed",
    };
    const event = { ...plan, providerResourceId: "p_fixture" };
    const grant = (change = {}) =>
      fulfil({ ...checkout, ...change }, checkout.id, ref, signing, event);
    const license = grant()!;
    assert.ok(license === grant(), "Replay changed licence");
    assert.ok(parseLicenseKey(license, TEST_PUBLIC_KEY));
    assert.ok(!parseLicenseKey(license));
    assert.ok(parseExtensionLicense(license, true));
    assert.ok(!parseExtensionLicense(license, false));
    assert.equal(grant({ status: "processing" }), null);
    for (const change of [
      { currency: "USD" },
      { amount: plan.amountMinor - 1 },
      { paymentId: "other" },
      { processingMode: "live" },
      { clientReferenceId: "other" },
      { metadata: { order_id: ref, product: "other" } },
    ])
      assert.throws(() => grant(change));
  },
);
test("checkout page uses the marketing site's design, not its own", () => {
  const read = (path: string) =>
    readFileSync(new URL(path, import.meta.url), "utf8");
  const page = read("./index.html");
  const site = read("../website/index.html");
  const styles = read("../website/style.css");
  assert.match(page, /<link rel="stylesheet" href="\/style\.css" \/>/);
  assert.doesNotMatch(page, /<style|\sstyle=/);
  for (const [, names] of page.matchAll(/class="([^"]+)"/g))
    for (const name of names.split(" "))
      assert.ok(
        styles.includes("." + name),
        `${name} is not in the site stylesheet`,
      );
  const mark = '<span class="mark" aria-hidden="true">▰</span>cloakshot';
  assert.ok(page.includes(mark) && site.includes(mark));
});
