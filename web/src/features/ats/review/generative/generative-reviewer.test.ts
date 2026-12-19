import assert from "node:assert/strict";
import { test } from "node:test";
import { deepFreeze, reviewAnalysis, reviewCv } from "../../testing/review-fixtures.ts";
import { runLocalAtsReview } from "../local-review.ts";
import { createOllamaModel, ollamaModelName, ollamaOrigin } from "./ollama.ts";

test("Qwen aporta citas verificables sin modificar el análisis ni usar texto libre del modelo", async () => {
  const analysis = deepFreeze(reviewAnalysis());
  const before = structuredClone(analysis);
  const proposals = await runLocalAtsReview({ analysis, cvText: reviewCv }, {
    generative: {
      id: "local:test",
      async complete({ data }) {
        assert.doesNotMatch(data, /Lucía Ficticia|Kubernetes/);
        const { requirements, evidence } = JSON.parse(data);
        const requirement = requirements.find(({ text }: { text: string }) =>
          text.includes("proveedores"),
        );
        const passage = evidence.find(({ text }: { text: string }) =>
          text.includes("Coordiné a tres proveedores"),
        );
        return {
          matches: [
            { requirement: requirement.id, evidence: 9999 },
            { requirement: 9999, evidence: passage.id },
            { requirement: requirement.id, evidence: passage.id, quote: "Cita inventada" },
            { requirement: requirement.id, evidence: passage.id },
          ],
        };
      },
    },
  });
  assert.deepEqual(analysis, before);
  const [suggestion] = Object.values(proposals.suggestions).flat();
  assert.equal(proposals.reports[0].accepted, 1);
  assert.match(suggestion.quote, /Coordiné a tres proveedores/);
  assert.match(suggestion.rationale ?? "", /proveedores/);
  assert.equal(suggestion.section, "experience");
});

test("Ollama valida la cuantización y solo usa loopback sin credenciales ni redirecciones", async () => {
  const calls: string[] = [];
  const model = createOllamaModel(async (url, options) => {
    calls.push(String(url));
    assert.equal(options?.mode, "cors");
    assert.equal(options?.credentials, "omit");
    assert.equal(options?.referrerPolicy, "no-referrer");
    assert.equal(options?.redirect, "error");
    assert.equal((options as { targetAddressSpace?: string }).targetAddressSpace, "loopback");
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, ollamaModelName);
    if (String(url).endsWith("/api/show")) {
      assert.deepEqual(Object.keys(body), ["model"]);
      return Response.json({ details: { quantization_level: "Q4_K_M" } });
    }
    assert.equal(body.options.num_ctx, 3072);
    assert.equal(body.options.num_batch, 128);
    assert.equal(body.options.temperature, 0);
    assert.equal(body.think, false);
    assert.equal(body.stream, false);
    assert.equal(body.format.type, "object");
    return Response.json({ done: true, message: { content: '{"matches":[]}' } });
  });
  const input = {
    instructions: "Test", data: "{}", format: { type: "object" }, signal: new AbortController().signal,
  };
  await model.complete(input);
  await model.complete(input);
  assert.deepEqual(calls, [
    ollamaOrigin + "/api/show",
    ollamaOrigin + "/api/chat",
    ollamaOrigin + "/api/chat",
  ]);
});

test("si falla Ollama se conserva el informe y el resultado de e5", async () => {
  const input = { analysis: reviewAnalysis(), cvText: reviewCv };
  const embeddings = {
    id: "e5:test",
    async embedQueries(texts: string[]) {
      return {
        vectors: Float32Array.from(texts.flatMap((text) =>
          text.includes("proveedores") ? [1, 0] : [0, 1],
        )),
        dimensions: 2,
      };
    },
    async embedPassages(texts: string[]) {
      return {
        vectors: Float32Array.from(texts.flatMap((text) =>
          text.includes("proveedores") ? [1, 0] : [0, 0],
        )),
        dimensions: 2,
      };
    },
  };
  const baseline = await runLocalAtsReview(input, { embeddings });
  const generative = createOllamaModel(async () => { throw new TypeError("fetch failed"); });
  const review = await runLocalAtsReview(input, { embeddings, generative });
  assert.deepEqual(review.suggestions, baseline.suggestions);
  assert.equal(review.reports[0].status, "completed");
  assert.equal(review.reports[1].errorCode, "ollama-unreachable");
});

test("un modelo con otra cuantización no recibe el texto", async () => {
  const urls: string[] = [];
  const model = createOllamaModel(async (url) => {
    urls.push(String(url));
    return Response.json({ details: { quantization_level: "Q8_0" } });
  });
  const input = { analysis: reviewAnalysis(), cvText: reviewCv };
  const { reports } = await runLocalAtsReview(input, { generative: model });
  assert.equal(reports[0].errorCode, "ollama-model-mismatch");
  assert.deepEqual(urls, [ollamaOrigin + "/api/show"]);
});
