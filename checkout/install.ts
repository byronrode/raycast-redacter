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
    : `<a class="button primary" href="${archive}" download>Download Cloakshot Test</a>
       <ol>
         <li>Unzip Cloakshot-Test.zip.</li>
         <li>Open Raycast and run <strong>Import Extension</strong>.</li>
         <li>Select the unzipped folder containing <strong>package.json</strong> and confirm.</li>
       </ol>`;
  return `<p class="sublede">Need Raycast? <a href="https://www.raycast.com/" target="_blank" rel="noopener noreferrer">Get Raycast</a></p>
    ${install}`;
}
