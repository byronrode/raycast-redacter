import type { offer } from "../src/plan";

export function renderSite(
  response: Response,
  current: ReturnType<typeof offer>,
) {
  return new HTMLRewriter()
    .on("title", {
      element(e) {
        e.prepend("Test mode · ");
      },
    })
    .on(".hero .eyebrow", {
      element(e) {
        e.setInnerContent("Yoco test mode · No money will move");
      },
    })
    .on("#pro-price", {
      element(e) {
        e.setInnerContent(current.price);
      },
    })
    .on(".pro h3", {
      element(e) {
        if (current.detail)
          e.after('<p class="sublede">' + current.detail + "</p>", {
            html: true,
          });
      },
    })
    .on("#buy", {
      element(e) {
        e.replace(
          '<a class="button primary" id="buy" href="/checkout?buy=1">Buy Pro</a>',
          { html: true },
        );
      },
    })
    .on(".pro .purchase-note", {
      element(e) {
        e.setInnerContent("Yoco test mode. Use a test card.");
      },
    })
    .transform(response);
}
