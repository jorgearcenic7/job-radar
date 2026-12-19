/*
API pública de la revisión híbrida del análisis ATS.

El motor determinista calcula el análisis; después, `runHybridReview` ejecuta los revisores
opcionales y devuelve aparte las frases del CV que proponen, ya comprobadas. En el navegador,
`runLocalAtsReview` usa multilingual-e5-small al pedir una revisión. Qwen se activa al pasar
explícitamente el adaptador de Ollama (ver docs/adr/0004-loopback-ollama-ats-review.md).
*/
export {
  defaultReviewTimeoutMs,
  runHybridReview,
  type HybridReviewOptions,
  type ReviewProgress,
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
export type { LocalChatModel } from "./generative/chat-model.ts";
export { createGenerativeReviewer } from "./generative/generative-reviewer.ts";
export { checkBrowserOllama, createBrowserOllamaModel } from "./generative/ollama.ts";
export { runLocalAtsReview } from "./local-review.ts";
export { subscribeEmbeddingDownload } from "./semantic/browser-embedding-model.ts";
