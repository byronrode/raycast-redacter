import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import test from "node:test";
import { startEditorSession } from "./editor-server";

test("both OCR workflows use the bundled worker, engine and language data", async () => {
  const source = readFileSync(resolve("assets/editor.js"), "utf8");
  const factory = source.slice(
    source.indexOf("  let detector;"),
    source.indexOf("  async function addSearchableText("),
  );
  let calls = 0;
  let options: Record<string, unknown> = {};
  const create = runInNewContext(`${factory}\ncreateOcrWorker;`, {
    window: {
      Tesseract: {
        createWorker: async (
          _language: string,
          _engine: number,
          config: Record<string, unknown>,
        ) => {
          calls++;
          options = config;
          return { recognize: async () => "ready" };
        },
      },
    },
    vendorUrl: (path: string) => `http://127.0.0.1:3000/session/vendor/${path}`,
  });
  const worker = await create();
  assert.equal(await create(), worker);
  assert.equal(calls, 1);
  assert.equal(options.workerBlobURL, false);
  assert.equal(options.cacheMethod, "none");
  assert.equal(
    options.workerPath,
    "http://127.0.0.1:3000/session/vendor/tesseract-worker.min.js",
  );
  assert.equal(
    options.corePath,
    "http://127.0.0.1:3000/session/vendor/ocr-core/",
  );
  assert.equal(
    options.langPath,
    "http://127.0.0.1:3000/session/vendor/ocr-lang",
  );
  assert.doesNotMatch(source, /Tesseract\.recognize\(/);
  assert.match(source, /worker = await createOcrWorker\(/);
  assert.match(source, /ocrWorker \?\?= await createOcrWorker\(/);
  const html = readFileSync(resolve("assets/editor.html"), "utf8");
  assert.doesNotMatch(html, /<script[^>]+https?:/);
  for (const file of [
    "tesseract.min.js",
    "tesseract-worker.min.js",
    "ocr-lang/eng.traineddata.gz",
    "ocr-core/tesseract-core-lstm.wasm.js",
    "ocr-core/tesseract-core-simd-lstm.wasm.js",
  ]) {
    assert.ok(existsSync(resolve("assets/vendor", file)), `${file} is bundled`);
  }
  assert.ok(existsSync(resolve("assets/fonts/PlusJakartaSans.ttf")));
});

test("PDF resources survive shutdown and repeated requests", async () => {
  const session = await startEditorSession(
    resolve("assets/icon.png"),
    "image/png",
    {},
    { assetsPath: resolve("assets") },
  );
  let resources;
  try {
    resources = await (
      await fetch(new URL("pdf-resources", session.url))
    ).json();
    await fetch(new URL("ready", session.url), { method: "POST" });
    await session.loaded;
  } finally {
    await session.close();
  }
  const source = readFileSync(resolve("assets/editor.js"), "utf8");
  const Factory = runInNewContext(
    source.slice(
      source.indexOf("  function pdfResourceFactory"),
      source.indexOf("  function vendorUrl"),
    ) + "\npdfResourceFactory(resources)",
    { resources, atob, Uint8Array },
  );
  const factory = new Factory();
  for (const [kind, folder, filename] of [
    ["standardFontDataUrl", "standard-fonts", "FoxitSerif.pfb"],
    ["cMapUrl", "cmaps", "Adobe-Japan1-UCS2.bcmap"],
    ["wasmUrl", "wasm", "openjpeg.wasm"],
  ]) {
    const request = { kind, filename };
    (await factory.fetch(request)).fill(0);
    assert.deepEqual(
      await factory.fetch(request),
      new Uint8Array(
        readFileSync(resolve("assets/vendor/pdfjs-" + folder, filename)),
      ),
    );
  }
  await assert.rejects(
    factory.fetch({ kind: "wasmUrl", filename: "../source" }),
    /PDF03/,
  );
});
