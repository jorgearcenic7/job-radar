import assert from "node:assert/strict";
import { test } from "node:test";
import { semanticEngine } from "../cv-match/infrastructure/semantic-engine.ts";
import {
  SemanticEngineError,
  type SemanticManifest,
} from "../cv-match/infrastructure/semantic-engine-types.ts";
import { reviewAnalysis, reviewCv } from "../testing/review-fixtures.ts";
import { runLocalAtsReview } from "./local-review.ts";
import { createBrowserEmbeddingModel } from "./semantic/browser-embedding-model.ts";

const file = { path: "test.json", size: 2, sha256: "" };
const manifest: SemanticManifest = {
  version: "test",
  model: { name: "test", source: "", license: "", parts: [], sha256: "" },
  tokenizer: file,
  tokenizerConfig: file,
  runtime: [],
  downloadBytes: 2,
};

test("en el navegador la revisión usa e5 por defecto y no llama a Ollama", async (t) => {
  const windowProperty = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
  t.after(() => {
    if (windowProperty) Object.defineProperty(globalThis, "window", windowProperty);
    else Reflect.deleteProperty(globalThis, "window");
  });
  t.mock.getter(semanticEngine, "supported", () => true);
  const readManifest = t.mock.method(semanticEngine, "manifest", async () => manifest);
  const load = t.mock.method(semanticEngine, "load", async () => null);
  const fetcher = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected network request");
  });
  t.mock.method(semanticEngine, "embed", async (texts: string[]) => ({
    vectors: Float32Array.from(texts, (text) =>
      Number(text.includes("proveedores")),
    ),
    dimensions: 1,
  }));
  const input = { analysis: reviewAnalysis(), cvText: reviewCv };
  await runLocalAtsReview({ ...input, analysis: { ...input.analysis, requirements: [] } });
  assert.equal(load.mock.callCount(), 0);

  const results = await Promise.all([runLocalAtsReview(input), runLocalAtsReview(input)]);
  assert.equal(readManifest.mock.callCount(), 1);
  assert.equal(load.mock.callCount(), 1);
  for (const result of results) {
    assert.deepEqual(result.reports.map(({ reviewerId }) => reviewerId), [
      "semantic:multilingual-e5-small",
    ]);
    assert.ok(Object.values(result.suggestions).flat().some(({ quote }) =>
      quote.includes("Coordiné a tres proveedores"),
    ));
  }
  assert.deepEqual((await runLocalAtsReview(input, { embeddings: false })).reports, []);
  assert.equal(fetcher.mock.callCount(), 0);
});

test("la siguiente revisión de e5 vuelve a cargar un worker que se cerró", async () => {
  let loads = 0;
  const model = createBrowserEmbeddingModel({
    supported: true,
    async manifest() { return manifest; },
    async isDownloaded() { return false; },
    async load() { loads += 1; return null; },
    async embed() {
      if (loads === 1) throw new SemanticEngineError("crashed");
      return { vectors: new Float32Array(1), dimensions: 1 };
    },
    async removeDownload() {},
  });
  await assert.rejects(model.embedQueries(["test"]), { code: "crashed" });
  await model.embedQueries(["test"]);
  assert.equal(loads, 2);
});
