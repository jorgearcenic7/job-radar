/*
Mide el análisis semántico con el modelo real, en Node y sin navegador.

Para cada CV ficticio de `src/features/ats/testing/semantic-corpus.ts` construye un resultado con
los requisitos del corpus como no reconocidos, obtiene las consultas y frases con
`semanticTargets` (el mismo filtrado que la web) y calcula los embeddings con `embedder.ts` y el
tokenizer compacto, los mismos módulos que ejecuta el worker del navegador. Después:

1. Comprueba que el tokenizer compacto da los mismos ids que el de @huggingface/tokenizers.
2. Calibra `floor`, `margin` y `maxPerRequirement` con la mitad `dev`: entre las combinaciones
   sin ningún falso positivo, la de mayor exhaustividad; a igualdad, la más exigente.
3. Informa de aciertos, falsos positivos y falsos negativos en `dev` y en `test` con los valores
   calibrados y con los de `defaultSemanticRules`, junto al motor determinista solo, que en estos
   requisitos no propone nada.
4. Mide la carga, el tiempo por texto y por CV, y la memoria máxima del proceso.

Requiere haber preparado antes el modelo (`npm run semantic:prepare`).
Uso: node scripts/semantic-benchmark.mjs [carpeta del modelo] [--threads N]
*/
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const threadsFlag = args.indexOf("--threads");
const threads = threadsFlag >= 0 ? Number(args[threadsFlag + 1]) : 1;
const positional = args.filter(
  (arg, index) => !arg.startsWith("--") && args[index - 1] !== "--threads",
);
const modelDir = path.resolve(
  positional[0] ?? path.join(root, "public", "semantic"),
);
const load = (file) => import(pathToFileURL(path.join(root, file)).href);
const mib = (bytes) => `${(bytes / 1048576).toFixed(0)} MiB`;

const ort = await import("onnxruntime-web");
const tokenizers = await import("@huggingface/tokenizers");
const worker = "src/features/ats/cv-match/infrastructure/semantic-worker";
const { createCompactTokenizer } = await load(`${worker}/compact-unigram.ts`);
const { createEmbedder } = await load(`${worker}/embedder.ts`);
const semantic = await load(
  "src/features/ats/cv-match/domain/semantic-candidates.ts",
);
const { semanticCases, semanticCvs } = await load(
  "src/features/ats/testing/semantic-corpus.ts",
);

const manifest = JSON.parse(
  fs.readFileSync(path.join(modelDir, "manifest.json"), "utf8"),
);
const versionDir = path.join(modelDir, manifest.version);
const read = (file) => fs.readFileSync(path.join(versionDir, file));
const tokenizerJson = JSON.parse(
  read(manifest.tokenizer.path).toString("utf8"),
);
const tokenizerConfig = JSON.parse(
  read(manifest.tokenizerConfig.path).toString("utf8"),
);

ort.env.wasm.numThreads = threads;
const rssBefore = process.memoryUsage().rss;
const initStart = performance.now();
const tokenizer = createCompactTokenizer(
  tokenizers,
  tokenizerJson,
  tokenizerConfig,
);
const model = new Uint8Array(
  Buffer.concat(manifest.model.parts.map((part) => read(part.path))),
);
const embedder = await createEmbedder({ ort, tokenizer, model });
const initMs = performance.now() - initStart;
const rssLoaded = process.memoryUsage().rss;

// Similitudes por CV: una matriz consultas × frases, con los casos en el orden de las consultas.
const groups = [];
const perCvMs = [];
let embedMs = 0;
let embeddedTexts = 0;
const allTexts = [];
for (const cv of Object.keys(semanticCvs)) {
  const cases = semanticCases.filter((item) => item.cv === cv);
  const result = {
    requirements: cases.map((item, index) => ({
      requirement: {
        kind: "unrecognized",
        id: `unrecognized:${index + 1}`,
        label: item.requirement,
        importance: "required",
        sources: [item.requirement],
      },
      status: "not-evaluable",
      reason: "",
      evidence: [],
      contribution: null,
    })),
  };
  const targets = semantic.semanticTargets(semanticCvs[cv], result);
  const queryTexts = targets.queries.map((q) => semantic.e5Query(q.text));
  const passageTexts = targets.passages.map((p) => semantic.e5Passage(p.text));
  allTexts.push(...queryTexts, ...passageTexts);
  const started = performance.now();
  const queries = await embedder.embed(queryTexts);
  const passages = await embedder.embed(passageTexts);
  const elapsed = performance.now() - started;
  perCvMs.push(elapsed);
  embedMs += elapsed;
  embeddedTexts += queryTexts.length + passageTexts.length;
  const { dimensions } = queries;
  const matrix = targets.queries.map((_, q) =>
    targets.passages.map((_, p) =>
      semantic.cosine(queries.vectors, q, passages.vectors, p, dimensions),
    ),
  );
  groups.push({ cv, cases, targets, matrix });
}

const rssAnalyzed = process.memoryUsage().rss;

// El tokenizer compacto debe dar exactamente los mismos ids que el de la biblioteca.
const reference = new tokenizers.Tokenizer(tokenizerJson, tokenizerConfig);
const mismatches = allTexts.filter(
  (text) =>
    JSON.stringify(reference.encode(text).ids) !==
    JSON.stringify(tokenizer.encode(text).ids),
);

function evaluate(rules, split) {
  const totals = { tp: 0, fp: 0, fn: 0, trapFp: 0, expected: 0, proposals: [] };
  for (const { cases, targets, matrix } of groups) {
    const review = semantic.selectSemanticCandidates(
      targets,
      (q, p) => matrix[q][p],
      rules,
    );
    cases.forEach((item, index) => {
      if (split && item.split !== split) return;
      const proposed = review[`unrecognized:${index + 1}`] ?? [];
      const isExpected = (text) =>
        item.expected.some((fragment) => text.includes(fragment));
      const found = item.expected.filter((fragment) =>
        proposed.some((candidate) => candidate.text.includes(fragment)),
      );
      totals.expected += item.expected.length;
      totals.tp += found.length;
      totals.fn += item.expected.length - found.length;
      for (const candidate of proposed) {
        if (isExpected(candidate.text)) continue;
        totals.fp += 1;
        const trap = item.traps.find((t) => candidate.text.includes(t.text));
        if (trap) totals.trapFp += 1;
        totals.proposals.push(
          `  FP ${trap ? `[trampa ${trap.kind}] ` : ""}«${item.requirement}» → «${candidate.text}»`,
        );
      }
    });
  }
  const precision =
    totals.tp + totals.fp ? totals.tp / (totals.tp + totals.fp) : 1;
  const recall = totals.expected ? totals.tp / totals.expected : 1;
  return { ...totals, precision, recall };
}

let best = null;
for (const maxPerRequirement of [1, 2]) {
  for (let floor = 0.8; floor <= 0.9001; floor += 0.005) {
    for (let margin = 0; margin <= 0.1001; margin += 0.005) {
      const rules = {
        floor: +floor.toFixed(3),
        margin: +margin.toFixed(3),
        maxPerRequirement,
      };
      const score = evaluate(rules, "dev");
      if (score.fp > 0) continue;
      // Con la misma exhaustividad gana la combinación más exigente (se recorren en orden creciente).
      if (!best || score.recall >= best.score.recall) best = { rules, score };
    }
  }
}

const line = (name, s) =>
  `${name.padEnd(34)} TP ${String(s.tp).padStart(2)}  FP ${String(s.fp).padStart(2)} (trampas ${s.trapFp})  FN ${String(s.fn).padStart(2)}  precisión ${(s.precision * 100).toFixed(0)} %  exhaustividad ${(s.recall * 100).toFixed(0)} %`;
const deterministic = (split) => {
  const cases = semanticCases.filter((item) => item.split === split);
  const expected = cases.reduce(
    (total, item) => total + item.expected.length,
    0,
  );
  return { tp: 0, fp: 0, trapFp: 0, fn: expected, precision: 1, recall: 0 };
};
const sorted = [...perCvMs].sort((a, b) => a - b);
const percentile = (p) =>
  sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];

console.log(
  `Modelo ${manifest.model.name} (${manifest.version}); ${semanticCases.length} casos, ${groups.length} CV; ${threads} hilo(s) WASM.`,
);
console.log(
  `Tokenizer compacto: ${allTexts.length - mismatches.length}/${allTexts.length} textos con los mismos ids que la biblioteca.`,
);
for (const text of mismatches.slice(0, 5)) console.log(`  distinto: «${text}»`);
console.log(
  `Carga ${initMs.toFixed(0)} ms; ${embeddedTexts} textos en ${embedMs.toFixed(0)} ms (${(embedMs / embeddedTexts).toFixed(1)} ms por texto).`,
);
console.log(
  `Por CV: mediana ${percentile(0.5).toFixed(0)} ms, p90 ${percentile(0.9).toFixed(0)} ms, máximo ${sorted.at(-1).toFixed(0)} ms.`,
);
console.log(
  `Memoria: RSS ${mib(rssBefore)} antes de cargar, ${mib(rssLoaded)} con el modelo cargado y ${mib(rssAnalyzed)} tras analizar todos los CV.`,
);
console.log(
  `\nCalibrado en dev: floor ${best.rules.floor}, margin ${best.rules.margin}, máximo ${best.rules.maxPerRequirement} por requisito`,
);
for (const split of ["dev", "test"]) {
  console.log(`\n[${split}]`);
  console.log(line("Motor determinista solo", deterministic(split)));
  console.log(line("Híbrido, valores calibrados", evaluate(best.rules, split)));
  const current = evaluate(semantic.defaultSemanticRules, split);
  console.log(line("Híbrido, defaultSemanticRules", current));
  for (const proposal of current.proposals) console.log(proposal);
}
const all = evaluate(semantic.defaultSemanticRules);
console.log(`\n[todo] ${line("defaultSemanticRules", all)}`);

// El mismo modelo a través de la revisión híbrida que usa la web: debe aceptar exactamente las
// propuestas medidas arriba y no descartar ninguna (todas son citas literales del CV).
const review = await load("src/features/ats/review/index.ts");
const reviewer = review.createSemanticReviewer(
  review.e5EmbeddingModel(embedder),
);
const hybrid = { accepted: 0, rejected: 0, ms: 0, failed: 0 };
for (const { cv, cases } of groups) {
  const analysis = {
    requirements: cases.map((item, index) => ({
      requirement: {
        kind: "unrecognized",
        id: `unrecognized:${index + 1}`,
        label: item.requirement,
        importance: "required",
        sources: [item.requirement],
      },
      status: "not-evaluable",
      reason: "",
      evidence: [],
      contribution: null,
    })),
  };
  const { reports } = await review.runHybridReview(
    { analysis, cvText: semanticCvs[cv] },
    [reviewer],
  );
  const [report] = reports;
  if (report.status !== "completed") hybrid.failed += 1;
  hybrid.accepted += report.accepted;
  hybrid.rejected += Object.values(report.rejected).reduce((a, b) => a + b, 0);
  hybrid.ms += report.ms;
}
console.log(
  `[híbrido] ${hybrid.accepted} propuestas aceptadas (esperadas ${all.tp + all.fp}), ${hybrid.rejected} descartadas, ${hybrid.failed} revisiones fallidas; ${hybrid.ms} ms en total.`,
);
if (hybrid.accepted !== all.tp + all.fp || hybrid.rejected || hybrid.failed) {
  process.exitCode = 1;
}
await embedder.dispose();
if (mismatches.length > 0) process.exitCode = 1;
