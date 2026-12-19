/*
Contrato de la revisión híbrida del análisis ATS.

El motor determinista (`cv-match`) decide los estados, los puntos y la cobertura, y es la única
fuente de verdad. Encima, uno o varios revisores opcionales proponen, para los requisitos que el
motor no ha acreditado, frases literales del CV que el usuario debe revisar. Un revisor puede ser
un modelo de embeddings (multilingual-e5-small en el navegador) o un LLM local (por ejemplo,
Qwen3 4B mediante Ollama): todos cumplen el mismo contrato y se sustituyen sin tocar el motor.

Lo que proponen nunca cambia el resultado determinista: llega aparte, atribuido a su revisor, y
solo si supera las comprobaciones de `hybrid-review.ts`.
*/
import type {
  AnalysisResult,
  CvSectionKind,
} from "../../cv-match/domain/types.ts";

/** Cómo propone un revisor: por similitud de embeddings o generando texto con un LLM. */
export type ReviewerKind = "embedding" | "generative";

/** Lo que recibe un revisor. El análisis es de solo lectura. */
export type ReviewInput = {
  readonly analysis: AnalysisResult;
  readonly cvText: string;
  /** Se cancela al agotar el tiempo del revisor o si quien pide la revisión la abandona. */
  readonly signal: AbortSignal;
};

/** Una propuesta: qué frase del CV podría respaldar qué requisito. */
export type ReviewSuggestion = {
  requirementId: string;
  /** Fragmento literal del CV. Si no aparece en el CV, se descarta. */
  quote: string;
  section?: CvSectionKind;
  /** Explicación breve, cuando el revisor la da (un LLM); los embeddings no la tienen. */
  rationale?: string;
};

export type Reviewer = {
  /** Identificador estable, por ejemplo `semantic:multilingual-e5-small` u `ollama:qwen3:4b`. */
  readonly id: string;
  readonly kind: ReviewerKind;
  /** Tiempo máximo de una revisión; si falta, se aplica el de la revisión híbrida. */
  readonly timeoutMs?: number;
  review(input: ReviewInput): Promise<ReviewSuggestion[]>;
};

/**
 * Por qué se descarta una propuesta:
 * - `unknown-requirement`: el requisito no existe en el análisis;
 * - `already-supported`: el motor ya lo acredita;
 * - `quote-not-in-cv`: falta la cita, está vacía o no aparece en el CV (una invención);
 * - `duplicate`: otra propuesta aceptada ya cita lo mismo para ese requisito.
 */
export type RejectionReason =
  "unknown-requirement" | "already-supported" | "quote-not-in-cv" | "duplicate";

export type ReviewerStatus = "completed" | "failed" | "timed-out" | "aborted";

/** Qué hizo cada revisor, para mostrarlo y medirlo; un fallo nunca se oculta. */
export type ReviewerReport = {
  reviewerId: string;
  kind: ReviewerKind;
  status: ReviewerStatus;
  accepted: number;
  rejected: Record<RejectionReason, number>;
  ms: number;
  /** Código del error cuando `status` es `failed`, si el error lo trae; si no, `unknown`. */
  errorCode?: string;
};

export type AttributedSuggestion = ReviewSuggestion & {
  reviewerId: string;
  kind: ReviewerKind;
};

export type HybridReview = {
  /** Propuestas aceptadas por id de requisito; un requisito sin propuestas no aparece. */
  suggestions: Record<string, AttributedSuggestion[]>;
  /** Un informe por revisor, en el orden en que se pidieron. */
  reports: ReviewerReport[];
};
