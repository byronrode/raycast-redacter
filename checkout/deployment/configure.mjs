import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { parseEnv } from "node:util";
const app = "https://cloakshot-yoco-test.rodehouse.workers.dev";
const env = parseEnv(readFileSync(".env-private/test.env", "utf8"));
if (!env.YOCO_SECRET_KEY?.startsWith("sk_test_"))
  throw new Error("Hosted test setup requires the Yoco test key.");
async function api(url, token, method = "GET", body) {
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(
      `Provider request failed: ${new URL(url).hostname} HTTP ${response.status}`,
    );
  return response.json();
}
const webhookUrl = `${app}/api/commerce/webhooks/yoco`;
const hooks = await api(
  "https://payments.yoco.com/api/webhooks",
  env.YOCO_SECRET_KEY,
);
const items = Array.isArray(hooks) ? hooks : hooks.subscriptions;
if (!Array.isArray(items))
  throw new Error("Unexpected webhook inventory response.");
const owned = items.find((hook) => hook.url === webhookUrl);
const savedPath = ".env-private/yoco-webhook.json";
let registration;
if (owned) {
  if (!existsSync(savedPath))
    throw new Error(
      "Hosted webhook already exists; recover its signing secret before proceeding.",
    );
  registration = JSON.parse(readFileSync(savedPath, "utf8"));
  if (registration.id !== owned.id)
    throw new Error("Saved webhook identity does not match provider.");
} else {
  registration = await api(
    "https://payments.yoco.com/api/webhooks",
    env.YOCO_SECRET_KEY,
    "POST",
    {
      name: "Cloakshot Pro test",
      url: webhookUrl,
      events: ["payment.succeeded"],
    },
  );
  writeFileSync(savedPath, JSON.stringify(registration), { mode: 0o600 });
}
const signingSecret = registration.secret;
if (typeof signingSecret !== "string" || !signingSecret.startsWith("whsec_"))
  throw new Error(
    "Provider did not supply the expected webhook signing secret.",
  );
if (registration.mode !== "test") throw Error("Wrong mode");
writeFileSync(
  ".env-private/secrets.json",
  JSON.stringify({
    YOCO_SECRET_KEY: env.YOCO_SECRET_KEY,
    YOCO_WEBHOOK_SECRET: signingSecret,
    TEST_KEY: readFileSync(".env-private/key.der").toString("base64"),
  }),
  { mode: 0o600 },
);
console.log(
  owned
    ? "Verified existing test subscription"
    : "Registered test subscription",
);
