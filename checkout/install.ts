import { getAvailability } from "../website/availability.js";

export const testExtension = "byronrode/cloakshot-test";
export const archive = "/Cloakshot-Test.zip";

export function installation(env: Record<string, string>) {
  const listing = getAvailability({
    enabled: env.VITE_RAYCAST_AVAILABLE,
    storeUrl: env.VITE_RAYCAST_STORE_URL,
  });
  const path = listing.available
    ? new URL(listing.href).pathname.slice(1).replace(/\/$/, "")
    : "";
  const store = /^[\w-]+\/[\w-]+$/.test(path);
  const install = store
    ? `<a class="button primary" href="raycast://extensions/${path}">Open in Raycast</a>`
    : `<ol class="steps">
        <li><div>
          <a class="button primary" href="${archive}" download>Download Cloakshot Test</a>
          <p>Unzip it to get a folder named <strong>Cloakshot-Test</strong>.</p>
        </div></li>
        <li><div>Open Raycast, type <strong>Import Extension</strong> and select it.</div></li>
        <li><div>Choose the <strong>Cloakshot-Test</strong> folder and confirm.</div></li>
      </ol>`;
  return `<div class="sublede">Cloakshot runs inside Raycast on your computer. Do not have it yet? <a href="https://www.raycast.com/" target="_blank" rel="noopener noreferrer">Get Raycast</a></div>
    ${install}`;
}

export function installPage(env: Record<string, string>) {
  return `<section class="hero checkout">
    <div class="intro">
      <h1>Install Cloakshot.</h1>
      <p class="lede">Five free shots every day. No account needed.</p>
      <a class="button text" href="/#pricing">See pricing</a>
    </div>
    <div class="pricing"><div class="plans"><article>
      ${installation(env)}
      <div class="sublede after-steps">Installed? Open Raycast, type <strong>Redact Image or PDF</strong> and select it.</div>
    </article></div></div>
  </section>`;
}
