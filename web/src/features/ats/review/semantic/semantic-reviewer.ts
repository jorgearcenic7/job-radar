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
  type SemanticTargets,
} from "../../cv-match/domain/semantic-candidates.ts";
import type { Reviewer, ReviewSuggestion } from "../domain/types.ts";
import type { EmbeddingModel } from "./embedding-model.ts";

export type SemanticSearch = {
  targets: SemanticTargets;
  similarity: (query: number, passage: number) => number;
  proposed: ReadonlySet<string>;
};

export function createSemanticReviewer(
  model: EmbeddingModel,
  rules: SemanticRules = defaultSemanticRules,
  onSearch?: (search: SemanticSearch) => void,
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
      const similarity = (q: number, p: number) =>
        cosine(queries.vectors, q, passages.vectors, p, queries.dimensions);
      const review = selectSemanticCandidates(targets, similarity, rules);
      onSearch?.({ targets, similarity, proposed: new Set(Object.keys(review)) });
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
