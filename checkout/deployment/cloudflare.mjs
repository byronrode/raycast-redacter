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
const args = process.argv.slice(2);
if (args[0] === "deploy") {
  execFileSync("npm", ["--prefix", "../website", "run", "build"], {
    stdio: "inherit",
  });
  execFileSync("npm", ["--prefix", "..", "run", "package:test"], {
    stdio: "inherit",
  });
  const { loadEnv } =
    await import("../../website/node_modules/vite/dist/node/index.js");
  const config = loadEnv("production", "../website", "VITE_RAYCAST_");
  args.push(
    "--var",
    "VITE_RAYCAST_AVAILABLE:" + (config.VITE_RAYCAST_AVAILABLE === "true"),
    "--var",
    "VITE_RAYCAST_STORE_URL:" + (config.VITE_RAYCAST_STORE_URL || "disabled"),
  );
  if (args.includes("--start-offer")) {
    args.splice(args.indexOf("--start-offer"), 1);
    const response = await fetch(
      "https://cloakshot-yoco-test.rodehouse.workers.dev/",
      { signal: AbortSignal.timeout(8000) },
    );
    const start = Date.parse(response.headers.get("date"));
    if (!response.ok || !Number.isFinite(start))
      throw Error("Cloudflare time unavailable");
    args.push("--var", "PREVIEW_START:" + new Date(start).toISOString());
  }
}
const result = spawnSync(
  process.execPath,
  ["node_modules/wrangler/bin/wrangler.js", ...args],
  { env, stdio: "inherit" },
);
process.exit(result.status ?? 1);
