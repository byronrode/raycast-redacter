import assert from "node:assert/strict";
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { cleanupStaleClipboardImages } from "./clipboard-cleanup";

test("a later launch removes stale clipboard copies without following links or deleting other files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "cloakshot-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const old = new Date(Date.now() - 11 * 60_000);
  const filename = (directory: string) => join(directory, "clipboard.png");
  const create = async (name: string, date = old) => {
    const directory = join(root, name);
    await mkdir(directory);
    await writeFile(filename(directory), "private");
    await utimes(filename(directory), date, date);
    await utimes(directory, date, date);
    return directory;
  };
  const stale = await create("image-redacter-ab12Cd");
  const fresh = await create("image-redacter-ef34Gh", new Date());
  const unrelated = await create("image-redacter-backups");
  await symlink(unrelated, join(root, "image-redacter-ij56Kl"), "dir");
  const mixed = await create("image-redacter-mn78Op");
  const other = join(mixed, "other.txt");
  await writeFile(other, "keep");
  await utimes(mixed, old, old);

  await cleanupStaleClipboardImages(root);
  await cleanupStaleClipboardImages(root);

  await assert.rejects(lstat(stale), { code: "ENOENT" });
  await assert.rejects(lstat(filename(mixed)), { code: "ENOENT" });
  assert.equal(await readFile(other, "utf8"), "keep");
  assert.equal(await readFile(filename(fresh), "utf8"), "private");
  assert.equal(await readFile(filename(unrelated), "utf8"), "private");
});
