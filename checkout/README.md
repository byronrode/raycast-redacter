# Cloakshot test checkout

Only deploy from this directory. Use the Rodehouse profile and the existing
Cloakshot test key material. Never use a production key. The test Worker has
no custom domain or zone routes.

1. Run `npm ci` in the repository root, website and checkout.
2. Run `CLOAKSHOT_KEY_FILE=.env-private/key.der ../node_modules/.bin/tsx --test yoco.test.ts` in checkout.
3. Run `node deployment/cloudflare.mjs deploy --dry-run`.
4. For initial setup only, use the protected test environment in
   `.env-private/test.env` and the matching Ed25519 PKCS8 file in `.env-private/key.der`.
   Run `node deployment/configure.mjs`. Keep the directory at 0700 and files at 0600.
   Run `node deployment/cloudflare.mjs secret bulk .env-private/secrets.json`.
5. Run `node deployment/cloudflare.mjs deploy`. Check the Worker version.
   Add `--start-offer` only to start a new 48-hour test window. This sets
   `PREVIEW_START` from the Cloudflare response date. Regular deploys keep it.
6. Select Card and use the test values Yoco displays. Complete any human check.
   Confirm that reloading the confirmation returns the same licence.

The [Yoco checkout read](https://developer.yoco.com/api-reference/checkout-api/checkout/get-checkout)
is the durable payment record. The Worker binds a signed reference to the order,
timestamp and USD and ZAR amounts. It checks the same order on webhook and
receipt requests. Ed25519 signs the same payload on each retry. The webhook
never returns a licence. The receipt requires the original browser's secure
cookie. It lasts 30 days or until a new checkout replaces it.
The confirmation link is `/checkout?result=success`. It grants nothing by itself.

The page uses the marketing site's design. The Worker serves `website/style.css`,
`website/public/icon.png` and `assets/fonts/PlusJakartaSans.ttf` unchanged.
Add checkout styles to `website/style.css`, never to this page. The screenshots in `docs/checkout` show the deployed test
page. Server replies after the start screen are fixtures. The license is not real.
`offer.ts` renders the price, the struck-through normal price and the countdown
for the site and the checkout from the server's offer. The `-ended` screenshots
come from a local Worker with a `PREVIEW_START` more than 48 hours in the past.

The subscription receives business events. The Worker ignores other products.
The provider, signature tests, pricing and deployment scripts adapt the
Rodehouse Field Notes implementation. The test launcher uses the server start time and prices in
`src/plan.ts`. Production remains closed.

## Install and test

Run `npm run package:test` or `npm run package:production` from the repository root.
Both use the existing build in an isolated directory. Only the test ZIP goes into
`website/dist`. The deploy command builds the site first and packages the test extension last.
The production ZIP stays in `dist/Cloakshot.zip`. Build selection never uses Raycast's development flag.

1. Open **How to install** on the test site. Download and unzip Cloakshot Test.
2. In Raycast, run **Import Extension** and select the folder containing package.json.
3. Use **Redact Image or PDF** under **Cloakshot Test**. Save a PNG and check the watermark.
4. Select **Buy Pro** on the site. Pay with the displayed Yoco test details.
5. If you installed in step 2, skip the download. Select **Activate Pro** and confirm the Raycast command.
6. Reopen the original image in Cloakshot Test. Save another PNG and compare the exports.

The test ID is `byronrode/cloakshot-test`. Leave other installations and their licenses alone.
If activation fails, copy the key and use **Manage License → Enter License Key** in Cloakshot Test.
The [Raycast command link](https://developers.raycast.com/information/lifecycle/deeplinks)
carries the key in the encoded context. Do not share the link.
`install.ts` holds the install steps once, for the install page and the confirmation. Keep the Store availability
switch off for test payments. A Store release cannot activate a test purchase.
