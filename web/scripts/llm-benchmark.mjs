/*
Compara el motor determinista, e5 y e5 + Qwen con las mismas etiquetas.
Uso: node scripts/llm-benchmark.mjs [--split dev|test|all]
*/
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import * as tokenizers from "@huggingface/tokenizers";
import * as ort from "onnxruntime-web";
import { analyzeMatch } from "../src/features/ats/cv-match/domain/analyze-match.ts";
import { normalize } from "../src/features/ats/cv-match/domain/text.ts";
import { createCompactTokenizer } from "../src/features/ats/cv-match/infrastructure/semantic-worker/compact-unigram.ts";
import { createEmbedder } from "../src/features/ats/cv-match/infrastructure/semantic-worker/embedder.ts";
import { createOllamaModel } from "../src/features/ats/review/generative/ollama.ts";
import { e5EmbeddingModel, runLocalAtsReview } from "../src/features/ats/review/index.ts";
import { llmProfiles } from "../src/features/ats/testing/llm-corpus.ts";
import { semanticCases, semanticCvs } from "../src/features/ats/testing/semantic-corpus.ts";

const requested = process.argv[2] === "--split" ? process.argv[3] : "all";
assert.ok(["dev", "test", "all"].includes(requested), "Usa --split dev|test|all");

const modelDir = new URL("../public/semantic/", import.meta.url);
const readJson = async (url) => JSON.parse(await fs.readFile(url, "utf8"));
const manifest = await readJson(new URL("manifest.json", modelDir));
const readAsset = (asset) => fs.readFile(new URL(`${manifest.version}/${asset.path}`, modelDir));
const tokenizer = createCompactTokenizer(
  tokenizers,
  JSON.parse(await readAsset(manifest.tokenizer)),
  JSON.parse(await readAsset(manifest.tokenizerConfig)),
);
ort.env.wasm.numThreads = 1;
const embedder = await createEmbedder({
  ort,
  tokenizer,
  model: Buffer.concat(await Promise.all(manifest.model.parts.map(readAsset))),
});
const embeddings = e5EmbeddingModel(embedder);
const generative = createOllamaModel();

function roleCorpus(split) {
  return llmProfiles.filter((profile) => profile.split === split).map((profile) => {
    const started = performance.now();
    const analysis = analyzeMatch(
      profile.cv,
      `Requirements\n${profile.requirements.map(({ line }) => `- ${line}`).join("\n")}`,
    );
    const analysisMs = performance.now() - started;
    const cases = profile.requirements.map((expected) => {
      const assessments = analysis.requirements.filter(({ requirement }) =>
        requirement.sources.some((source) => normalize(source) === normalize(expected.line)),
      );
      assert.equal(assessments.length, 1, `${profile.id}: ${expected.line}`);
      return {
        assessment: assessments[0],
        expected: expected.evidence ? [expected.evidence] : [],
        expectSupported: expected.supported === true,
        expectPartial: expected.partial === true,
        traps: expected.trap ? [expected.trap] : [],
      };
    });
    return { id: profile.id, cvText: profile.cv, analysis, cases, analysisMs };
  });
}

function legacyCorpus(split) {
  return Object.entries(semanticCvs).map(([id, cvText]) => {
    // El corpus original mide relaciones que el determinista ya había dejado sin acreditar.
    const cases = semanticCases.filter((item) => item.cv === id && item.split === split)
      .map((item, index) => ({
        assessment: {
          requirement: { id: `legacy:${index}`, kind: "unrecognized", label: item.requirement },
          status: "not-evaluable",
          evidence: [],
        },
        expected: item.expected,
        traps: item.traps.map(({ text }) => text),
      }));
    return { id: `original-${id}`, cvText, cases, analysis: { requirements: cases.map((item) => item.assessment) } };
  }).filter(({ cases }) => cases.length > 0);
}

const empty = () => ({ tp: 0, fp: 0, fn: 0, traps: 0, partials: 0, failures: 0, ms: [] });
const hasMatch = (text, fragments) => fragments.some((fragment) =>
  normalize(text).includes(normalize(fragment)),
);

function score(totals, profile, review, ms) {
  totals.ms.push(ms);
  totals.failures += review.reports.filter(({ status }) => status !== "completed").length;
  for (const item of profile.cases) {
    const { assessment, expected, expectSupported, expectPartial, traps } = item;
    const proposals = review.suggestions[assessment.requirement.id] ?? [];
    const credited = assessment.status === "supported";
    if (expectSupported) {
      if (credited) totals.tp += 1;
      else totals.fn += 1;
    } else if (credited) {
      totals.fp += 1;
    }
    if (expectPartial && assessment.partial && !credited && proposals.length === 0) {
      totals.partials += 1;
    }
    if (expected.length > 0) {
      if (proposals.some(({ quote }) => hasMatch(quote, expected))) totals.tp += 1;
      else totals.fn += 1;
    }
    for (const { quote } of proposals) {
      if (!hasMatch(quote, expected)) totals.fp += 1;
      if (hasMatch(quote, traps)) totals.traps += 1;
    }
  }
}

async function compare(profiles, label) {
  const methods = [
    { name: "determinista", options: { embeddings: false } },
    { name: "e5", options: { embeddings } },
    { name: "e5 + Qwen", options: { embeddings, generative } },
  ];
  console.log(`\n[${label}] ${profiles.length} CV, ${profiles.reduce((sum, item) => sum + item.cases.length, 0)} requisitos`);
  for (const { name, options } of methods) {
    const totals = empty();
    for (const profile of profiles) {
      const started = performance.now();
      const review = await runLocalAtsReview(profile, options);
      score(totals, profile, review, (profile.analysisMs ?? 0) + performance.now() - started);
      for (const report of review.reports) {
        if (report.status !== "completed") {
          console.error(`${profile.id} ${report.reviewerId}: ${report.status} ${report.errorCode ?? ""}`);
        }
      }
    }
    const sorted = totals.ms.toSorted((a, b) => a - b);
    const mean = totals.ms.reduce((sum, ms) => sum + ms, 0) / totals.ms.length;
    const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1];
    console.log(`${name}: TP=${totals.tp} FP=${totals.fp} FN=${totals.fn} trampas=${totals.traps} parciales=${totals.partials} fallos=${totals.failures} media=${Math.round(mean)}ms p95=${Math.round(p95)}ms`);
    if (totals.failures) process.exitCode = 1;
  }
}

try {
  const splits = requested === "all" ? ["dev", "test"] : [requested];
  for (const split of splits) {
    await compare(legacyCorpus(split), `corpus original / ${split}`);
    await compare(roleCorpus(split), `perfiles sintéticos / ${split}`);
  }
} finally {
  await embedder.dispose();
}
