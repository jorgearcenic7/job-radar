import { runHybridReview, type HybridReviewOptions } from "./domain/hybrid-review.ts";
import type { ReviewInput, Reviewer } from "./domain/types.ts";
import type { LocalChatModel } from "./generative/chat-model.ts";
import { createGenerativeReviewer } from "./generative/generative-reviewer.ts";
import { defaultBrowserEmbeddings } from "./semantic/browser-embedding-model.ts";
import type { EmbeddingModel } from "./semantic/embedding-model.ts";
import { createSemanticReviewer, type SemanticSearch } from "./semantic/semantic-reviewer.ts";

/** e5 es la revisión inicial del navegador. La revisión avanzada requiere un modelo explícito. */
export function runLocalAtsReview(
  input: Omit<ReviewInput, "signal">,
  { embeddings = defaultBrowserEmbeddings(), generative, signal, onProgress, timeoutMs }: {
    /** Inyecta otro modelo o pasa false para usar solo el resultado determinista. */
    embeddings?: EmbeddingModel | false;
    /** Activa la revisión avanzada con un modelo que el cliente ya eligió. */
    generative?: LocalChatModel;
  } & HybridReviewOptions = {},
) {
  const reviewers: Reviewer[] = [];
  let search: SemanticSearch | undefined;
  if (embeddings) {
    reviewers.push(createSemanticReviewer(
      embeddings,
      undefined,
      generative ? (result) => { search = result; } : undefined,
    ));
  }
  if (generative) {
    reviewers.push(createGenerativeReviewer(generative, () => search));
  }
  return runHybridReview(input, reviewers, { signal, onProgress, timeoutMs });
}
