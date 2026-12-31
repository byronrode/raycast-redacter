import type { offer } from "../src/plan";

type Offer = ReturnType<typeof offer>;

function timeLeft(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}h ${two(Math.floor(s / 60) % 60)}m ${two(s % 60)}s left`;
}

export function offerView(current: Offer) {
  if (!current.remainingMs) return { normal: "", band: "", script: "" };
  return {
    normal: `<s><span class="sr-only">Normal price </span>${current.normal}</s>`,
    band: `<div class="offer"><div class="offer-time"><span>48-hour launch price</span><span id="offer-left" role="timer">${timeLeft(current.remainingMs)}</span></div><p><span>Ends ${current.ends}.</span> <span>Normal price ${current.normal}.</span></p></div>`,
    // The server sends the time left, so a wrong clock on the device cannot change it.
    script: `<script>{
const end = Date.now() + ${current.remainingMs}, left = document.getElementById("offer-left");
const two = (n) => String(n).padStart(2, "0");
const tick = () => {
  const ms = end - Date.now();
  if (ms <= 0) { clearInterval(timer); location.reload(); return; }
  const s = Math.ceil(ms / 1000);
  left.textContent = Math.floor(s / 3600) + "h " + two(Math.floor(s / 60) % 60) + "m " + two(s % 60) + "s left";
};
const timer = setInterval(tick, 1000);
addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });
}</script>`,
  };
}

// One rendering of the price for the site and the checkout.
export function renderOffer(response: Response, current: Offer, live = true) {
  const { normal, band, script } = offerView(current);
  return new HTMLRewriter()
    .on("#pro-price", {
      element(e) {
        e.setInnerContent(current.price);
        e.after(normal, { html: true });
      },
    })
    .on(".pro h3", {
      element(e) {
        e.after(band, { html: true });
      },
    })
    .on("body", {
      element(e) {
        if (live) e.append(script, { html: true });
      },
    })
    .transform(response);
}
