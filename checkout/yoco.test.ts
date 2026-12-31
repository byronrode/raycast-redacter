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
import { activateFromLink } from "../src/activation";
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
  "verified test receipt is stable and cannot activate an imported production build",
  { skip: !process.env.CLOAKSHOT_KEY_FILE },
  async () => {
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
    assert.ok(!parseExtensionLicense(license));
    const result = await activateFromLink({ licenseKey: license }, async () =>
      assert.fail("Production must not save a test key"),
    );
    assert.match(result?.error ?? "", /LIC06/);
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
  const start = Date.parse("2026-12-31T11:15:00+02:00");
  const view = offerView(offer(start, start));
  const page =
    read("./index.html") + installPage({}) + view.normal + view.band;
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

import { buy } from "./buy";
import { offerView } from "./offer";
import { offer, TEST_URL } from "../src/plan";

test("the offer shows the normal price and server deadline, then disappears", () => {
  const start = Date.parse("2026-12-31T11:15:00+02:00");
  const end = Date.parse("2027-01-02T11:15:00+02:00");
  const view = offerView(offer(start + 1000, start));
  assert.match(view.normal, /<s>.*\$99\.99<\/s>/);
  assert.match(view.band, /48-hour launch price.*47h 59m 59s left/);
  assert.match(
    view.band,
    /Ends 2 Jan 2027, 11:15 SAST\..*Normal price \$99\.99\./,
  );
  assert.match(
    view.script,
    new RegExp(`Date\\.now\\(\\) \\+ ${end - start - 1000},`),
  );
  assert.deepEqual(offerView(offer(end, start)), {
    normal: "",
    band: "",
    script: "",
  });
});

test("Yoco receives only the server price, including at expiry", async (t) => {
  const start = Date.parse("2026-12-31T11:15:00+02:00");
  const end = Date.parse("2027-01-02T11:15:00+02:00");
  let now = start;
  t.mock.method(Date, "now", () => now);
  const payments: {
    amount: number;
    currency: string;
    expiresAt?: string;
    successUrl: string;
  }[] = [];
  let crossBoundary = false;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url.startsWith("https://api.coinbase.com/")) {
      if (crossBoundary) now = end;
      return Response.json({
        data: { currency: "USD", rates: { ZAR: "18.053957666666666" } },
      });
    }
    assert.equal(url, "https://payments.yoco.com/api/checkouts");
    const request = JSON.parse(String(init.body));
    payments.push(request);
    return Response.json({
      ...request,
      id: "ch_fixture",
      processingMode: "test",
      redirectUrl: "https://c.yoco.com/checkout/ch_fixture",
    });
  });
  const provider = yocoProvider(env, "test")!;
  const submit = (displayed: string) => buy(provider, key, start, displayed);
  await assert.rejects(submit("1"), { status: 409 });
  await submit("999");
  assert.equal(payments[0].expiresAt, new Date(end).toISOString());
  assert.equal(payments[0].successUrl, TEST_URL + "/checkout?result=success");
  now = end - 1;
  crossBoundary = true;
  await assert.rejects(submit("999"), { status: 409 });
  await assert.rejects(submit("999"), { status: 409 });
  await submit("9999");
  assert.deepEqual(
    payments.map((p) => [p.currency, p.amount]),
    [
      ["ZAR", 18036],
      ["ZAR", 180522],
    ],
  );
  assert.equal(payments[1].expiresAt, undefined);
});

import { runInNewContext } from "node:vm";
import { archive, installation, installPage, testExtension } from "./install";

test("the install instructions switch only for an enabled Raycast listing", () => {
  const disabled = installation({});
  assert.ok(disabled.includes(archive));
  assert.equal(disabled.match(/<li>/g)?.length, 3);
  assert.ok(installPage({}).includes(disabled), "One source for the steps");
  assert.doesNotMatch(installPage({}).replace(/<[^>]+>/g, ""), /package\.json|\bZIP\b|develop/i);
  const enabled = installation({
    VITE_RAYCAST_AVAILABLE: "true",
    VITE_RAYCAST_STORE_URL:
      "https://www.raycast.com/byronrode/cloakshot-redact-images-pdfs",
  });
  assert.match(
    enabled,
    /raycast:\/\/extensions\/byronrode\/cloakshot-redact-images-pdfs/,
  );
  assert.ok(!enabled.includes(archive));
});

test("a paid receipt reveals installation, activation and a copy fallback", async () => {
  const page = readFileSync(new URL("./index.html", import.meta.url), "utf8")
    .replace("<!--INSTALL-->", installation({}))
    .replace("TEST_EXTENSION", testExtension);
  const script = page.match(/<script>([\s\S]*?)<\/script>/)![1];
  if (process.env.CHECK_LIVE_CONFIRMATION) {
    const res = await fetch(TEST_URL + "/checkout?result=success");
    assert.equal(res.status, 200);
    const live = await res.text();
    assert.ok(live.includes(script) && live.includes(installation({})));
  }
  assert.match(
    page,
    />1<\/span>Install Cloakshot[\s\S]+Import Extension[\s\S]+>2<\/span>Activate Pro[\s\S]+Your license key/,
  );
  const elements = Object.fromEntries(
    Array.from(page.matchAll(/id="([^"]+)"/g), (m) => [
      m[1],
      { hidden: true, textContent: "", style: {} },
    ]),
  );
  elements["pro-price"].textContent = offer(Date.now(), null).price;
  const license = "CLOAK-fixture.signature";
  let copied = "";
  const ctx = {
    document: {
      getElementById: (id: string) => elements[id],
      querySelector: () => ({}),
      fonts: { ready: Promise.resolve() },
    },
    addEventListener: () => {},
    location: { search: "?result=success" },
    URLSearchParams,
    setInterval,
    clearInterval,
    AbortSignal,
    navigator: {
      clipboard: {
        writeText: (text: string) => {
          copied = text;
        },
      },
    },
    fetch: async (path: string) => {
      assert.equal(path, "/receipt");
      return Response.json({ license });
    },
  };
  runInNewContext(script, ctx);
  await new Promise((resolve) => setImmediate(resolve));
  for (const id of ["setup", "license", "copy"])
    assert.equal(elements[id].hidden, false);
  const url = new URL(elements.activate.href);
  assert.equal(url.protocol, "raycast:");
  assert.equal(url.host, "extensions");
  assert.equal(url.pathname, "/byronrode/cloakshot-test/manage-license");
  assert.deepEqual(JSON.parse(url.searchParams.get("context")!), {
    licenseKey: license,
  });
  await elements.copy.onclick();
  assert.equal(copied, license);
});
