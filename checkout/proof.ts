import { createHmac, randomUUID } from "node:crypto";
import { issueLicenseKey, parseLicenseKey } from "../src/license";
import { TEST_PUBLIC_KEY } from "../src/test-public";
import { NORMAL_CENTS } from "../src/plan";
import { CommerceError } from "./commerce";

function mac(body: string, key: string) {
  return createHmac("sha256", key)
    .update("cloakshot-pro:test:" + body)
    .digest("base64url");
}
export function reference(
  amount: number,
  key: string,
  cents = NORMAL_CENTS,
  now = Date.now(),
) {
  const body = [randomUUID(), now, cents, amount].join("_");
  return body + "_" + mac(body, key);
}
export function fulfil(
  data: any,
  checkout: string,
  ref: string,
  key: string,
  event?: { amountMinor: number; currency: string; providerResourceId: string },
) {
  const [id, time, usd, amount] = ref.split("_");
  const body = [id, time, usd, amount].join("_");
  if (
    ref !== body + "_" + mac(body, key) ||
    !Number.isSafeInteger(Number(usd)) ||
    data.id !== checkout ||
    data.processingMode !== "test" ||
    data.metadata?.product !== "cloakshot-pro" ||
    data.metadata.order_id !== ref ||
    data.clientReferenceId !== ref ||
    data.amount !== Number(amount) ||
    data.currency !== "ZAR" ||
    (event &&
      (event.amountMinor !== data.amount ||
        event.currency !== data.currency ||
        event.providerResourceId !== data.paymentId))
  )
    throw new CommerceError(403, "mismatch", "Payment details do not match.");
  if (
    data.status !== "completed" ||
    typeof data.paymentId !== "string" ||
    !data.paymentId
  )
    return null;
  const license = issueLicenseKey(
    "Cloakshot test",
    key,
    new Date(Number(time)),
    id,
  );
  if (!parseLicenseKey(license, TEST_PUBLIC_KEY))
    throw Error("Signing configuration invalid");
  return license;
}
