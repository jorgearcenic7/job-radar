/*
Revisor por similitud de embeddings. Reutiliza las reglas de `semantic-candidates.ts`: qué
requisitos se consultan (nunca tecnologías, años, idiomas ni titulaciones), qué frases del CV se
usan y cuándo una frase destaca lo bastante para proponerla.

Los umbrales (`defaultSemanticRules`) están calibrados para multilingual-e5-small con
`scripts/semantic-benchmark.mjs`. Otro modelo de embeddings da similitudes en otra escala: hay que
calibrar sus propias reglas con ese script antes de usarlo.
*/
import {
  cosine,
  defaultSemanticRules,
  selectSemanticCandidates,
  semanticTargets,
  type SemanticRules,
} from "../../cv-match/domain/semantic-candidates.ts";
import type { Reviewer, ReviewSuggestion } from "../domain/types.ts";
import type { EmbeddingModel } from "./embedding-model.ts";

export function createSemanticReviewer(
  model: EmbeddingModel,
  rules: SemanticRules = defaultSemanticRules,
): Reviewer {
  return {
    id: `semantic:${model.id}`,
    kind: "embedding",
    async review({ analysis, cvText, signal }) {
      const targets = semanticTargets(cvText, analysis);
      if (targets.queries.length === 0 || targets.passages.length === 0) {
        return [];
      }
      const queries = await model.embedQueries(
        targets.queries.map((query) => query.text),
      );
      signal.throwIfAborted();
      const passages = await model.embedPassages(
        targets.passages.map((passage) => passage.text),
      );
      signal.throwIfAborted();
      const review = selectSemanticCandidates(
        targets,
        (q, p) =>
          cosine(queries.vectors, q, passages.vectors, p, queries.dimensions),
        rules,
      );
      return Object.entries(review).flatMap(([requirementId, candidates]) =>
        candidates.map((candidate): ReviewSuggestion => ({
          requirementId,
          quote: candidate.text,
          section: candidate.section,
        })),
      );
    },
  };
}
