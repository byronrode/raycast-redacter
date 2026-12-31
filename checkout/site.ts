export function renderSite(response: Response) {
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
    .on("[data-availability]", {
      element(e) {
        e.removeAttribute("data-availability");
        e.setAttribute("href", "/install");
        const nav = e.getAttribute("class") === "nav-action";
        e.setInnerContent(nav ? "How to install" : "Install free");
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
