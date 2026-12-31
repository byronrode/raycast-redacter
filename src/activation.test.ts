import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
import { activateFromLink } from "./activation";
import { issueLicenseKey, parseLicenseKey } from "./license";

test("ordinary launch does nothing and invalid links never write a license", async () => {
  const save = async () => assert.fail("unexpected license write");
  assert.equal(await activateFromLink(undefined, save), undefined);
  for (const context of [
    null,
    {},
    [],
    { licenseKey: " " },
    { licenseKey: 5 },
    { licenseKey: "CLOAK-bad.signature" },
  ]) {
    assert.ok((await activateFromLink(context, save))?.error);
  }
});

test("a signed activation link saves the same key as paste and reports write errors", async () => {
  const pair = generateKeyPairSync("ed25519");
  const privateKey = pair.privateKey
    .export({ type: "pkcs8", format: "der" })
    .toString("base64");
  const publicKey = pair.publicKey
    .export({ type: "spki", format: "der" })
    .toString("base64");
  const key = issueLicenseKey("buyer@example.com", privateKey);
  const verify = (value: string) => parseLicenseKey(value, publicKey);
  const context = JSON.parse(
    decodeURIComponent(encodeURIComponent(JSON.stringify({ licenseKey: key }))),
  );
  const saved: string[] = [];
  const result = await activateFromLink(
    context,
    async (value) => {
      saved.push(value);
      return verify(value)!;
    },
    verify,
  );
  assert.ok(result?.license);
  assert.ok(saved.length === 1 && saved[0] === key);
  const failure = await activateFromLink(
    context,
    async () => {
      throw Error("Storage failed");
    },
    verify,
  );
  assert.match(failure?.error ?? "", /LIC05/);
});
