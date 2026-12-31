import { lstat, readdir, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// An unloaded command cannot run onClose. Leave active imports alone and
// remove only the file created by readClipboardImage, never a directory tree.
export async function cleanupStaleClipboardImages(root = tmpdir()) {
  const cutoff = Date.now() - 10 * 60_000;
  let failed = false;
  for (const name of await readdir(root)) {
    if (!/^image-redacter-[a-zA-Z0-9]{6}$/.test(name)) continue;
    const directory = join(root, name);
    const file = join(directory, "clipboard.png");
    try {
      const folder = await lstat(directory);
      if (
        !folder.isDirectory() ||
        folder.mtimeMs >= cutoff ||
        (process.getuid && folder.uid !== process.getuid())
      )
        continue;
      const image = await lstat(file);
      if (!image.isFile() || image.mtimeMs >= cutoff) continue;
      await unlink(file);
      await rmdir(directory);
    } catch (error) {
      // Another launch can remove the file first. Leave unrelated files intact.
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOENT" && code !== "ENOTEMPTY") failed = true;
    }
  }
  if (failed)
    throw new Error("Could not remove all old clipboard copies (CL01).");
}
