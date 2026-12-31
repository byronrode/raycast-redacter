import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";

const target = process.argv[2];
if (!["test", "production"].includes(target)) {
  throw Error("Choose a test or production build.");
}
const test = target === "test";
const root = resolve(import.meta.dirname, "..");
const destination = join(
  root,
  test ? "website/dist/Cloakshot-Test.zip" : "dist/Cloakshot.zip",
);
const staging = mkdtempSync(join(root, ".package-"));
try {
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  for (const entry of ["src", "assets", "tsconfig.json"]) {
    cpSync(join(root, entry), join(staging, entry), { recursive: true });
  }
  symlinkSync(
    realpathSync(join(root, "node_modules")),
    join(staging, "node_modules"),
    "dir",
  );
  const buildTarget = join(staging, "src/build-target.ts");
  if (
    readFileSync(buildTarget, "utf8").trim() !==
    "export const TEST_BUILD = false;"
  ) {
    throw Error("The source must default to production.");
  }
  if (test) {
    writeFileSync(buildTarget, "export const TEST_BUILD = true;\n");
    manifest.name = "cloakshot-test";
    manifest.title = "Cloakshot Test";
    for (const command of manifest.commands) command.subtitle = manifest.title;
  }
  writeFileSync(
    join(staging, "package.json"),
    JSON.stringify(manifest, null, 2),
  );
  execFileSync("npm", ["run", "build"], { cwd: staging, stdio: "inherit" });

  // Include only the runtime payload. Source maps contain the original sources.
  const dist = join(staging, "dist");
  const files = manifest.commands.map(({ name }) => name + ".js");
  const archive = join(staging, "extension.zip");
  execFileSync(
    "zip",
    ["-q", "-X", "-r", "-MM", archive, "package.json", "assets", ...files],
    { cwd: dist },
  );
  execFileSync("unzip", ["-tq", archive]);
  mkdirSync(dirname(destination), { recursive: true });
  renameSync(archive, destination);
  console.log("Packaged", destination);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
