import { cmyk, PDFDocument } from "pdf-lib";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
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

test("OCR startup failure still confirms readiness and enables manual editing", async () => {
  const source = readFileSync(resolve("assets/editor.js"), "utf8");
  const elements: Record<
    string,
    { hidden?: boolean; disabled?: boolean; checked?: boolean }
  > = {
    "#loading": { hidden: false },
    "#ocrError": { hidden: true },
    "#searchableOutput": { checked: true },
  };
  const requests: string[] = [];
  let bound = false;
  const prepare = runInNewContext(
    source.slice(
      source.indexOf("  async function prepare("),
      source.indexOf("  function newPage("),
    ) +
      source.slice(
        source.indexOf("  let detector;"),
        source.indexOf("  async function addSearchableText("),
      ) +
      "\nprepare",
    {
      $: (selector: string) => (elements[selector] ??= {}),
      state: {},
      document: { fonts: { ready: Promise.resolve() } },
      fetch: async (path: string) => {
        requests.push(path);
        return { ok: true, json: async () => ({ kind: "pdf" }) };
      },
      loadPdf: async () => {},
      configureForKind() {},
      updatePlanBadge() {},
      showPage: async () => {},
      currentPage: () => ({ source: {} }),
      bindControls() {
        bound = true;
      },
      loadScript: async () => {},
      vendorUrl: (path: string) => path,
      window: {
        Tesseract: {
          createWorker: async (
            _lang: string,
            _mode: number,
            options: { errorHandler: (error: Error) => void },
          ) => {
            options.errorHandler(new Error("Language unavailable"));
            return new Promise(() => {});
          },
        },
      },
      setTimeout,
      clearTimeout,
    },
  );
  await prepare({ update() {} });
  assert.deepEqual(requests, ["./config", "./ready"]);
  assert.ok(bound);
  assert.equal(elements["#loading"].hidden, true);
  assert.equal(elements["#ocrError"].hidden, false);
  assert.equal(elements["#detectTextButton"].disabled, true);
  assert.equal(elements["#searchableOutput"].checked, false);
  assert.equal(elements["#searchableOutput"].disabled, true);
});

test("PDF worker renders CMYK with the bundled ICC profile after server shutdown", async (t) => {
  const session = await startEditorSession(
    resolve("assets/icon.png"),
    "image/png",
    {},
    { assetsPath: resolve("assets") },
  );
  const location = new URL("pdf-worker.mjs", session.url);
  const worker = runInNewContext("({location})", { location });
  try {
    const script = await (await fetch(location)).text();
    await runInNewContext(
      "(async () => {" +
        script.replace('await import("./vendor/pdf.worker.min.mjs");', "") +
        "\n})()",
      {
        self: worker,
        fetch: (path: string) => fetch(new URL(path, location)),
        URL,
        Uint8Array,
        atob,
        Response,
      },
    );
    await fetch(new URL("ready", session.url), { method: "POST" });
    await session.loaded;
  } finally {
    await session.close();
  }
  const source = readFileSync(resolve("assets/editor.js"), "utf8");
  const options = runInNewContext(
    source.slice(
      source.indexOf("  function pdfOptions"),
      source.indexOf("  function loadScript"),
    ) + "\npdfOptions()",
    { URL, location },
  );
  for (const [kind, folder, filename] of [
    ["standardFontDataUrl", "standard-fonts", "FoxitSerif.pfb"],
    ["cMapUrl", "cmaps", "Adobe-Japan1-UCS2.bcmap"],
    ["wasmUrl", "wasm", "openjpeg.wasm"],
  ]) {
    const url = options[kind] + filename;
    await (await worker.fetch(url)).arrayBuffer();
    assert.deepEqual(
      new Uint8Array(await (await worker.fetch(url)).arrayBuffer()),
      new Uint8Array(
        readFileSync(resolve("assets/vendor/pdfjs-" + folder, filename)),
      ),
    );
  }
  await assert.rejects(worker.fetch(new URL("source", location)), /PDF03/);
  const requests: string[] = [];
  const previous = Object.getOwnPropertyDescriptor(
    globalThis,
    "XMLHttpRequest",
  );
  Object.defineProperty(globalThis, "XMLHttpRequest", {
    configurable: true,
    value: class extends worker.XMLHttpRequest {
      send() {
        requests.push(new URL(this.url).pathname.split("/").pop()!);
        super.send();
      }
    },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "XMLHttpRequest", previous);
    else Reflect.deleteProperty(globalThis, "XMLHttpRequest");
  });
  const pdf = await PDFDocument.create();
  pdf
    .addPage([32, 32])
    .drawRectangle({ width: 32, height: 32, color: cmyk(1, 0, 0, 0) });
  const task = getDocument({ ...options, data: await pdf.save() });
  try {
    const page = await (await task.promise).getPage(1);
    const ops = await page.getOperatorList();
    assert.deepEqual(requests, ["qcms_bg.wasm", "CGATS001Compat-v2-micro.icc"]);
    assert.deepEqual(ops.argsArray[ops.fnArray.indexOf(OPS.setFillRGBColor)], [
      "#00adef",
    ]);
  } finally {
    await task.destroy();
  }
});
