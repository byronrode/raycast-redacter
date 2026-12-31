# Cloakshot launch

The Raycast extension stays at the repository root. `website/` contains the
single-page Vite marketing site. No account or hosted editor is needed.

## Commercial model

Approved: five branded free files per local day and USD 19.99 once-off for unlimited
unbranded use. Keep the source MIT licensed. Do not implement the proposed USD1
per-shot option for launch: it adds payment and redemption friction to a quick
clipboard workflow. A single lifetime tier is clearer and matches the approved
choice. Donations alone would remove the selected paid upgrade.

## Verification

```sh
npm ci --include=optional
npm test
npm run typecheck
npm run lint
npm run build
npm --prefix website ci --include=optional
npm run site:build
```

Open the distribution build in Raycast. Verify a new image, clipboard input,
redaction, undo, all frame backgrounds, PNG copy/save, and redacted PDF export.
Free usage counts distinct files on open; reopening today's file costs nothing.
The sixth new file is preview-only. Reset is available only in development.

## Payment gate

Use Rodehouse's Yoco hosted checkout in test mode on a separate Cloudflare Worker.
Keep the production site closed. The preview launch in `src/plan.ts` starts at
midnight SAST on 31 December 2026. Pro costs USD 9.99 for seven days, then
USD 19.99 once. The production launch stays unset. Quote the USD price in
rand on the server. Send Yoco the exact price in ZAR cents.

Verify each webhook signature against the original request bytes and timestamp.
Check the payment on the server. Match the test mode, completed status, payment ID,
amount, currency, product and order reference. Never trust the browser redirect.
Return the same licence on retry. Duplicate notifications must never issue a second licence.

Sign only with the separate test Ed25519 key. Keep private keys out of Git, logs
and client bundles. Raycast development accepts the test public key. Released builds
accept only the production public key, including when loading saved licences.
Enter the copied key under Manage License > Enter License Key in development.


## Raycast Store

Use `extensions/cloakshot-redact-images-pdfs/` for the Store copy of the root extension. Keep `checkout/` and `website/` out of that copy.

Official requirements: https://developers.raycast.com/basics/prepare-an-extension-for-store
and https://manual.raycast.com/extensions-guidelines . The extension must be
MIT licensed and submitted as a PR to https://github.com/raycast/extensions .
The reviewed public rules do not explicitly approve or forbid this local paid
unlock; disclose the model in the PR and ask reviewers to confirm acceptance.
Publishing a PR does not mean Store availability. Review first contact is
normally within a week, subject to availability.

Keep site installation copy accurate until approval; do not link a nonexistent
Store listing. Do not include external analytics in the extension. Browser
canvas screenshots differ from the required Raycast command screenshots; label
them accurately and provide the requested command screenshots separately.

## Hosting

Vercel account `ignislabs`, team `ignis`. Use project `cloakshot`, root
`website`, production branch `develop`. Register `cloakshot.app` as canonical
and redirect `cloakshot.com` to it. Preserve unrelated DNS and email records.
Use the exact DNS values returned by Vercel domain inspection.
