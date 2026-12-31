import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Reuse the named account's existing login; never inherit the default Ignis credentials.
delete process.env.CLOUDFLARE_API_TOKEN;
const account = "1073bf349b69054361545d648722c3f0";
const identity = JSON.parse(
  execFileSync("cf", ["auth", "whoami", "--profile", "rodehouse"], {
    encoding: "utf8",
  }),
);
if (
  !identity.authenticated ||
  !identity.accounts.some((item) => item.id === account)
)
  throw new Error("Authenticate the Rodehouse cf profile before deploying.");
const credential = JSON.parse(
  readFileSync(
    join(homedir(), "Library/Preferences/cloudflare/config/rodehouse.json"),
    "utf8",
  ),
);
const env = {
  ...process.env,
  CLOUDFLARE_ACCOUNT_ID: account,
  CLOUDFLARE_API_TOKEN: credential.oauth_token,
};
delete env.CLOUDFLARE_API_KEY;
delete env.CLOUDFLARE_EMAIL;
const result = spawnSync(
  process.execPath,
  ["node_modules/wrangler/bin/wrangler.js", ...process.argv.slice(2)],
  { env, stdio: "inherit" },
);
process.exit(result.status ?? 1);
