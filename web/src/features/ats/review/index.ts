/*
API pública de la revisión híbrida del análisis ATS.

El motor determinista calcula el análisis; después, `runHybridReview` ejecuta los revisores
opcionales y devuelve aparte las frases del CV que proponen, ya comprobadas. Hoy hay un revisor,
el semántico con multilingual-e5-small en el navegador; un LLM local se añade implementando
`Reviewer`, sin tocar el motor (ver docs/adr/0003-hybrid-ats-review.md).
*/
export {
  defaultReviewTimeoutMs,
  runHybridReview,
  type HybridReviewOptions,
} from "./domain/hybrid-review.ts";
export type {
  AttributedSuggestion,
  HybridReview,
  RejectionReason,
  Reviewer,
  ReviewerKind,
  ReviewerReport,
  ReviewerStatus,
  ReviewInput,
  ReviewSuggestion,
} from "./domain/types.ts";
export {
  e5EmbeddingModel,
  type EmbeddingModel,
  type Embeddings,
  type TextEmbedder,
} from "./semantic/embedding-model.ts";
export { createSemanticReviewer } from "./semantic/semantic-reviewer.ts";
