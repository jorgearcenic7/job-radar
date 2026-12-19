/*
Revisión híbrida: ejecuta los revisores opcionales sobre un análisis determinista ya calculado y
devuelve solo las propuestas que se pueden comprobar.

Garantías, válidas para cualquier revisor (embeddings o LLM):
- El análisis no se modifica: estados, puntos y cobertura siguen siendo los del motor.
- Solo se aceptan propuestas para requisitos que existen y que el motor no ha acreditado.
- La cita debe aparecer literalmente en el CV (con los espacios normalizados): un revisor
  generativo no puede inventar evidencias.
- Cada revisor tiene su tiempo máximo y se cancela al agotarlo; si falla, los demás siguen y el
  fallo queda en su informe.
- Los revisores se ejecutan uno detrás de otro, en el orden recibido, para no acumular memoria:
  en un equipo modesto, un modelo de embeddings y un LLM a la vez pueden no caber.
*/
import type { AnalysisResult } from "../../cv-match/domain/types.ts";
import type {
  AttributedSuggestion,
  HybridReview,
  RejectionReason,
  Reviewer,
  ReviewerKind,
  ReviewerReport,
  ReviewSuggestion,
} from "./types.ts";

export type HybridReviewOptions = {
  /** Tiempo máximo de cada revisor que no declare el suyo. */
  timeoutMs?: number;
  /** Abandona la revisión: el revisor en curso se cancela y los siguientes no se ejecutan. */
  signal?: AbortSignal;
  onProgress?: (progress: ReviewProgress) => void;
};

export type ReviewProgress =
  | { phase: "reviewing"; kind: ReviewerKind }
  | { phase: "reviewed"; review: HybridReview };

export const defaultReviewTimeoutMs = 30_000;

// Espacios en blanco y forma Unicode: un salto de línea en el CV y un espacio en la cita valen igual.
const normalizeQuote = (text: string) =>
  text.normalize("NFC").replace(/\s+/g, " ").trim();

const noRejections = (): Record<RejectionReason, number> => ({
  "unknown-requirement": 0,
  "already-supported": 0,
  "quote-not-in-cv": 0,
  duplicate: 0,
});

const errorCodeOf = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "unknown";
};

type Outcome =
  | { kind: "done"; suggestions: unknown }
  | { kind: "error"; error: unknown }
  | { kind: "timeout" }
  | { kind: "aborted" };

/** Ejecuta un revisor con su tiempo máximo, sin dejar promesas rechazadas sin atender. */
async function runReviewer(
  reviewer: Reviewer,
  analysis: AnalysisResult,
  cvText: string,
  timeoutMs: number,
  outer: AbortSignal | undefined,
): Promise<Outcome> {
  const controller = new AbortController();
  const abort = () => controller.abort(outer?.reason);
  outer?.addEventListener("abort", abort, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const work = Promise.resolve()
      .then(() =>
        reviewer.review({ analysis, cvText, signal: controller.signal }),
      )
      .then(
        (suggestions): Outcome => ({ kind: "done", suggestions }),
        (error: unknown): Outcome => ({ kind: "error", error }),
      );
    const timeout = new Promise<Outcome>((resolve) => {
      timer = setTimeout(() => resolve({ kind: "timeout" }), timeoutMs);
    });
    const aborted = new Promise<Outcome>((resolve) => {
      if (controller.signal.aborted) resolve({ kind: "aborted" });
      controller.signal.addEventListener(
        "abort",
        () => resolve({ kind: "aborted" }),
        { once: true },
      );
    });
    const outcome = await Promise.race([work, timeout, aborted]);
    // Al agotar el tiempo se avisa al revisor para que libere lo que esté usando.
    if (outcome.kind === "timeout") controller.abort();
    return outcome;
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", abort);
  }
}

const isSuggestion = (value: unknown): value is ReviewSuggestion =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as ReviewSuggestion).requirementId === "string" &&
  typeof (value as ReviewSuggestion).quote === "string";

export async function runHybridReview(
  input: { analysis: AnalysisResult; cvText: string },
  reviewers: readonly Reviewer[],
  { timeoutMs = defaultReviewTimeoutMs, signal, onProgress }: HybridReviewOptions = {},
): Promise<HybridReview> {
  const { analysis, cvText } = input;
  const statusById = new Map(
    analysis.requirements.map((item) => [item.requirement.id, item.status]),
  );
  const cv = normalizeQuote(cvText);
  const accepted = new Map<string, AttributedSuggestion[]>();
  const seen = new Set<string>();
  const reports: ReviewerReport[] = [];
  function snapshot(): HybridReview {
    // En el orden del análisis. Las listas emitidas no cambian al añadir nuevas propuestas.
    const suggestions: HybridReview["suggestions"] = {};
    for (const { requirement } of analysis.requirements) {
      const list = accepted.get(requirement.id);
      if (list) suggestions[requirement.id] = [...list];
    }
    return { suggestions, reports: [...reports] };
  }
  const publish = () => onProgress?.({ phase: "reviewed", review: snapshot() });

  for (const reviewer of reviewers) {
    const report: ReviewerReport = {
      reviewerId: reviewer.id,
      kind: reviewer.kind,
      status: "aborted",
      accepted: 0,
      rejected: noRejections(),
      ms: 0,
    };
    reports.push(report);
    if (signal?.aborted) continue;

    onProgress?.({ phase: "reviewing", kind: reviewer.kind });
    const started = performance.now();
    const outcome = await runReviewer(
      reviewer,
      analysis,
      cvText,
      reviewer.timeoutMs ?? timeoutMs,
      signal,
    );
    report.ms = Math.round(performance.now() - started);

    if (outcome.kind === "timeout") report.status = "timed-out";
    if (outcome.kind === "error") {
      report.status = "failed";
      report.errorCode = errorCodeOf(outcome.error);
    }
    if (outcome.kind === "done" && !Array.isArray(outcome.suggestions)) {
      report.status = "failed";
      report.errorCode = "invalid-output";
    }
    if (outcome.kind !== "done" || !Array.isArray(outcome.suggestions)) {
      publish();
      continue;
    }

    report.status = "completed";
    for (const item of outcome.suggestions as unknown[]) {
      const reject = (reason: RejectionReason) => {
        report.rejected[reason] += 1;
      };
      if (!isSuggestion(item)) {
        reject("quote-not-in-cv");
        continue;
      }
      const status = statusById.get(item.requirementId);
      if (status === undefined) {
        reject("unknown-requirement");
        continue;
      }
      if (status === "supported") {
        reject("already-supported");
        continue;
      }
      const quote = normalizeQuote(item.quote);
      if (quote === "" || !cv.includes(quote)) {
        reject("quote-not-in-cv");
        continue;
      }
      const key = `${item.requirementId}\u0000${quote}`;
      if (seen.has(key)) {
        reject("duplicate");
        continue;
      }
      seen.add(key);
      const suggestion: AttributedSuggestion = {
        requirementId: item.requirementId,
        quote: item.quote.trim(),
        reviewerId: reviewer.id,
        kind: reviewer.kind,
      };
      if (item.section !== undefined) suggestion.section = item.section;
      if (item.rationale?.trim()) suggestion.rationale = item.rationale.trim();
      const list = accepted.get(item.requirementId) ?? [];
      list.push(suggestion);
      accepted.set(item.requirementId, list);
      report.accepted += 1;
    }
    publish();
  }

  return snapshot();
}
