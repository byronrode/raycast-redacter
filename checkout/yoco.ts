import { createHmac, timingSafeEqual } from "node:crypto";
import { CommerceError } from "./commerce.ts";

const identityPattern = /^[a-zA-Z0-9_-]{1,150}$/;
const base64Pattern = /^[A-Za-z0-9+/]+={0,2}$/;

export function verifyYocoSignature(
  raw: Buffer,
  signature: string | undefined,
  headers: { id?: string; timestamp?: string },
  secret: string,
  now = Date.now(),
) {
  const { id, timestamp } = headers;
  if (
    !id ||
    !identityPattern.test(id) ||
    !timestamp ||
    !/^\d{1,12}$/.test(timestamp)
  )
    throw new CommerceError(
      401,
      "invalid_signature",
      "The webhook signature is invalid.",
    );
  if (Math.abs(now / 1000 - Number(timestamp)) > 180)
    throw new CommerceError(
      401,
      "expired_webhook",
      "The webhook timestamp is outside the allowed window.",
    );
  const expected = createHmac("sha256", Buffer.from(secret.slice(6), "base64"))
    .update(`${id}.${timestamp}.`)
    .update(raw)
    .digest();
  const valid = signature?.split(" ").some((part) => {
    const [version, encoded, extra] = part.split(",");
    if (version !== "v1" || !encoded || extra || !base64Pattern.test(encoded))
      return false;
    const received = Buffer.from(encoded, "base64");
    return (
      received.length === expected.length && timingSafeEqual(received, expected)
    );
  });
  if (!valid)
    throw new CommerceError(
      401,
      "invalid_signature",
      "The webhook signature is invalid.",
    );
}

export function yocoProvider(env: NodeJS.ProcessEnv, mode: "test") {
  if (mode !== "test") throw Error("test mode only");
  const key = env.YOCO_SECRET_KEY;
  const secret = env.YOCO_WEBHOOK_SECRET;
  if (key && !key.startsWith(`sk_${mode}_`))
    throw new Error(
      `Yoco credentials do not match the explicit ${mode} commerce mode.`,
    );
  if (
    secret &&
    (!secret.startsWith("whsec_") ||
      !base64Pattern.test(secret.slice(6)) ||
      Buffer.from(secret.slice(6), "base64").length < 16)
  )
    throw new Error(
      "The Yoco webhook secret must be the whsec_ signing secret from registration.",
    );
  if (!key || !secret) return null;
  return {
    name: "yoco",
    async checkout(
      order: { id: string },
      plan: { currency: string; amountMinor: number; offerExpiry?: string },
      returnUrl: string,
    ) {
      if (plan.currency !== "ZAR")
        throw new CommerceError(
          400,
          "unsupported_currency",
          "Yoco checkout supports ZAR only.",
        );
      const redirect = (result: string) => {
        const url = new URL(returnUrl);
        url.searchParams.set("result", result);
        return url.href;
      };
      let response: Response;
      try {
        response = await fetch("https://payments.yoco.com/api/checkouts", {
          method: "POST",
          signal: AbortSignal.timeout(10_000),
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
            "Idempotency-Key": order.id,
          },
          body: JSON.stringify({
            amount: plan.amountMinor,
            expiresAt: plan.offerExpiry,
            currency: plan.currency,
            successUrl: redirect("success"),
            cancelUrl: redirect("cancelled"),
            failureUrl: redirect("failed"),
            metadata: { order_id: order.id, product: "cloakshot-pro" },
            clientReferenceId: order.id,
          }),
        });
      } catch {
        throw new CommerceError(
          502,
          "provider_unavailable",
          "Yoco checkout could not be reached. Try again.",
        );
      }
      if (!response.ok)
        throw new CommerceError(
          502,
          "provider_unavailable",
          "Yoco checkout is temporarily unavailable. Try again.",
        );
      const data = (await response.json()) as Record<string, any>;
      if (
        typeof data.id !== "string" ||
        !identityPattern.test(data.id) ||
        data.processingMode !== mode ||
        data.amount !== plan.amountMinor ||
        data.currency !== "ZAR" ||
        data.metadata?.order_id !== order.id ||
        typeof data.redirectUrl !== "string"
      )
        throw new CommerceError(
          502,
          "invalid_provider_checkout",
          "Yoco did not return the expected checkout.",
        );
      let url: URL;
      try {
        url = new URL(data.redirectUrl);
      } catch {
        throw new CommerceError(
          502,
          "invalid_provider_checkout",
          "Yoco returned an invalid checkout URL.",
        );
      }
      if (
        url.protocol !== "https:" ||
        url.hostname !== "c.yoco.com" ||
        url.username ||
        url.password ||
        url.port
      )
        throw new CommerceError(
          502,
          "invalid_provider_checkout",
          "Yoco returned an invalid checkout URL.",
        );
      return { url: url.href, checkoutId: data.id };
    },
    async webhook(raw: Buffer, signature: string | undefined, headers = {}) {
      verifyYocoSignature(raw, signature, headers, secret);
      let data;
      try {
        data = JSON.parse(raw.toString("utf8"));
      } catch {
        throw new CommerceError(
          400,
          "invalid_event",
          "The webhook body is invalid.",
        );
      }
      if (!data || typeof data !== "object" || Array.isArray(data))
        throw new CommerceError(
          400,
          "invalid_event",
          "The webhook body is invalid.",
        );
      if (
        !["payment.succeeded", "payment.failed", "refund.succeeded"].includes(
          data.type,
        )
      )
        return null;
      const payload = data.payload;
      const refund = data.type === "refund.succeeded";
      const failed = data.type === "payment.failed";
      if (
        typeof data.id !== "string" ||
        !identityPattern.test(data.id) ||
        !payload ||
        payload.mode !== mode ||
        payload.type !== (refund ? "refund" : "payment") ||
        payload.status !== (failed ? "failed" : "succeeded") ||
        !Number.isSafeInteger(payload.amount) ||
        payload.amount <= 0 ||
        payload.currency !== "ZAR" ||
        typeof payload.id !== "string" ||
        !identityPattern.test(payload.id) ||
        typeof payload.metadata?.checkoutId !== "string" ||
        !identityPattern.test(payload.metadata.checkoutId)
      )
        throw new CommerceError(
          400,
          "unverified_payment",
          "The Yoco event does not match the expected payment mode or fields.",
        );
      return {
        provider: "yoco",
        eventId: data.id,
        providerCheckoutId: payload.metadata.checkoutId,
        providerResourceId: payload.id,
        status: refund ? "refunded" : failed ? "pending" : "paid",
        amountMinor: payload.amount,
        currency: payload.currency,
        testMode: mode === "test",
      };
    },
  };
}
