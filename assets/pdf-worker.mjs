// PDF.js needs worker fetch for ICC conversion. Its colour engine reads two
// files synchronously, while fonts, maps and image codecs use fetch. Keep both
// paths private to this worker, with no network fallback after initialization.
if (typeof document !== "undefined") throw new Error("PDF worker unavailable (PDF05).");
const response = await fetch("./pdf-resources");
if (!response.ok) throw new Error("Could not load PDF resources (PDF03).");
installResources(await response.json());
await import("./vendor/pdf.worker.min.mjs");

function installResources(resources) {
  const files = new Map();
  for (const [path, encoded] of Object.entries(resources)) {
    const url = new URL("./vendor/" + path, self.location.href).href;
    files.set(url, Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0)));
  }

  function read(url) {
    const bytes = files.get(String(url));
    if (!bytes) throw new Error("Missing PDF resource (PDF03).");
    return bytes;
  }

  self.fetch = async (url) => new Response(read(url));
  self.XMLHttpRequest = class {
    open(method, url, async) {
      if (method !== "GET" || async !== false) throw new Error("Unexpected PDF request (PDF03).");
      this.url = url;
    }
    send() {
      this.response = read(this.url).slice().buffer;
    }
  };
}
