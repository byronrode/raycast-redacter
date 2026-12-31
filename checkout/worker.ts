import page from "./index.html";
import styles from "../website/style.css";
import icon from "../website/public/icon.png";
import font from "../assets/fonts/PlusJakartaSans.ttf";
import { priceCents } from "../src/plan";
import { CommerceError } from "./commerce";
import { fetchCheckoutQuote } from "./pricing";
import { yocoProvider } from "./yoco";
import { reference, fulfil } from "./proof";
const origin = "https://cloakshot-yoco-test.rodehouse.workers.dev";
const headers = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
};
// The marketing site's own files, at the paths its stylesheet expects.
const assets: Record<string, [BodyInit, string]> = {
  "/style.css": [styles, "text/css;charset=utf-8"],
  "/icon.png": [icon, "image/png"],
  "/assets/fonts/PlusJakartaSans.ttf": [font, "font/ttf"],
};
function json(body: unknown, status = 200, extra = {}) {
  return Response.json(body, { status, headers: { ...headers, ...extra } });
}
export default {
  async fetch(req: Request, env: Record<string, string>) {
    try {
      const url = new URL(req.url);
      if (url.origin !== origin) return json({}, 404);
      const path = url.pathname;
      if (req.method === "GET" && path === "/")
        return new Response(
          page.replace("PRICE", (priceCents() / 100).toFixed(2)),
          {
            headers: { ...headers, "Content-Type": "text/html;charset=utf-8" },
          },
        );
      const asset = req.method === "GET" && assets[path];
      if (asset)
        return new Response(asset[0], {
          headers: {
            ...headers,
            "Content-Type": asset[1],
            "Cache-Control": "public, max-age=3600",
          },
        });
      const provider = yocoProvider(env, "test");
      if (!provider || !env.TEST_KEY) return json({}, 503);
      async function read(id: string) {
        if (!/^[a-zA-Z0-9_-]{1,150}$/.test(id))
          throw new CommerceError(400, "id", "Invalid checkout");
        const res = await fetch(
          "https://payments.yoco.com/api/checkouts/" + id,
          {
            headers: { Authorization: "Bearer " + env.YOCO_SECRET_KEY },
            signal: AbortSignal.timeout(8000),
            cache: "no-store",
          },
        );
        if (!res.ok) throw Error("Checkout read failed");
        return (await res.json()) as any;
      }
      if (req.method === "POST" && path === "/api/commerce/webhooks/yoco") {
        const h = req.headers;
        const event = await provider.webhook(
          Buffer.from(await req.arrayBuffer()),
          h.get("webhook-signature") ?? undefined,
          {
            id: h.get("webhook-id") ?? undefined,
            timestamp: h.get("webhook-timestamp") ?? undefined,
          },
        );
        if (event?.status === "paid") {
          const data = await read(event.providerCheckoutId);
          if (data.metadata?.product !== "cloakshot-pro")
            return json({ ignored: true });
          if (
            !fulfil(
              data,
              event.providerCheckoutId,
              data.clientReferenceId,
              env.TEST_KEY,
              event,
            )
          )
            return json({}, 503);
          console.log("Cloakshot signed payment verified");
        }
        return json({ received: true });
      }
      if (req.method !== "POST" || req.headers.get("origin") !== origin)
        return json({}, 403);
      if (path === "/buy") {
        const cents = priceCents();
        if ((await req.text()) !== String(cents)) return json({}, 409);
        const quote = await fetchCheckoutQuote(cents);
        if (cents !== priceCents()) return json({}, 409);
        const id = reference(quote.amountMinor, env.TEST_KEY);
        const order = await provider.checkout({ id }, quote, origin + "/");
        return json({ url: order.url, amount: quote.amountMinor }, 200, {
          "Set-Cookie":
            "__Host-receipt=" +
            order.checkoutId +
            "." +
            id +
            "; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000",
        });
      }
      if (path === "/receipt") {
        const receipt = req.headers
          .get("cookie")
          ?.match(/(?:^|; *)__Host-receipt=([^;]+)/)?.[1];
        if (!receipt) return json({}, 403);
        const [checkout, ref] = receipt.split(".");
        const license = fulfil(
          await read(checkout),
          checkout,
          ref,
          env.TEST_KEY,
        );
        return license ? json({ license }) : json({ pending: true }, 202);
      }
      return json({}, 404);
    } catch (e) {
      return json(
        { error: e instanceof CommerceError ? e.code : "unavailable" },
        e instanceof CommerceError ? e.status : 502,
      );
    }
  },
};
