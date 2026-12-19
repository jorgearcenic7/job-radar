import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  deepFreeze,
  reviewAnalysis,
  reviewCv,
} from "../../testing/review-fixtures.ts";
import { assertEqual, assertMatchObject } from "../../testing/support.ts";
import { runHybridReview, type ReviewProgress } from "./hybrid-review.ts";
import type { Reviewer, ReviewSuggestion } from "./types.ts";

const providers =
  "Coordiné a tres proveedores externos de logística para cumplir los plazos de entrega.";
const collaboration =
  "Colaboré a diario con diseño y producto para priorizar las mejoras de la web.";

function reviewer(
  id: string,
  suggestions: ReviewSuggestion[] | (() => Promise<ReviewSuggestion[]>),
  extra: Partial<Reviewer> = {},
): Reviewer {
  return {
    id,
    kind: "embedding",
    review: async () =>
      typeof suggestions === "function" ? suggestions() : suggestions,
    ...extra,
  };
}

const input = () => ({ analysis: reviewAnalysis(), cvText: reviewCv });

describe("hybrid review", () => {
  it("never changes the deterministic analysis", async () => {
    const analysis = deepFreeze(reviewAnalysis());
    const before = structuredClone(analysis);
    await runHybridReview({ analysis, cvText: reviewCv }, [
      reviewer("semantic:fake", [
        { requirementId: "concept:teamwork", quote: collaboration },
      ]),
    ]);
    assertEqual(analysis, before);
  });

  it("accepts literal quotes for requirements the engine did not support, attributed and in analysis order", async () => {
    const review = await runHybridReview(input(), [
      reviewer("semantic:fake", [
        { requirementId: "unrecognized:1", quote: providers },
        {
          requirementId: "concept:teamwork",
          quote: `  Colaboré a diario con diseño\ny producto para priorizar las mejoras de la web.`,
          section: "experience",
        },
      ]),
    ]);
    assertEqual(Object.keys(review.suggestions), [
      "concept:teamwork",
      "unrecognized:1",
    ]);
    assertMatchObject(review.suggestions["concept:teamwork"], [
      {
        reviewerId: "semantic:fake",
        kind: "embedding",
        section: "experience",
      },
    ]);
    assertMatchObject(review.reports, [
      { reviewerId: "semantic:fake", status: "completed", accepted: 2 },
    ]);
  });

  it("rejects unknown or supported requirements, invented or missing quotes and duplicates", async () => {
    const review = await runHybridReview(input(), [
      reviewer("semantic:fake", [
        { requirementId: "concept:teamwork", quote: collaboration },
        { requirementId: "concept:inexistente", quote: collaboration },
        { requirementId: "concept:react", quote: collaboration },
        {
          requirementId: "unrecognized:1",
          quote: "Negocié contratos con veinte proveedores internacionales.",
        },
        { requirementId: "unrecognized:1", quote: "   " },
        { requirementId: "unrecognized:1" } as unknown as ReviewSuggestion,
      ]),
      reviewer("ollama:fake", [
        // La misma cita con otros espacios: ya está aceptada.
        {
          requirementId: "concept:teamwork",
          quote: collaboration.replace(" ", "\n"),
        },
      ]),
    ]);
    assertEqual(Object.keys(review.suggestions), ["concept:teamwork"]);
    assertEqual(review.reports[0].rejected, {
      "unknown-requirement": 1,
      "already-supported": 1,
      "quote-not-in-cv": 3,
      duplicate: 0,
    });
    assert.equal(review.reports[1].rejected.duplicate, 1);
    assert.equal(review.reports[1].accepted, 0);
  });

  it("combines an embedding reviewer and a generative one, keeping each rationale", async () => {
    const llm = reviewer(
      "ollama:fake-llm",
      [
        {
          requirementId: "unrecognized:1",
          quote: providers,
          rationale: "  Coordinar proveedores es gestionarlos.  ",
        },
      ],
      { kind: "generative" },
    );
    const semantic = reviewer("semantic:fake", [
      { requirementId: "concept:teamwork", quote: collaboration },
    ]);
    for (const reviewers of [[semantic], [llm], [semantic, llm]]) {
      const review = await runHybridReview(input(), reviewers);
      assert.equal(review.reports.length, reviewers.length);
    }
    const review = await runHybridReview(input(), [semantic, llm]);
    assertEqual(review.suggestions["unrecognized:1"], [
      {
        requirementId: "unrecognized:1",
        quote: providers,
        rationale: "Coordinar proveedores es gestionarlos.",
        reviewerId: "ollama:fake-llm",
        kind: "generative",
      },
    ]);
  });

  it("reports a failing reviewer with its error code and keeps running the others", async () => {
    const failing = reviewer("semantic:fake", async () => {
      throw Object.assign(new Error("sin red"), { code: "download" });
    });
    const throwsSynchronously: Reviewer = {
      id: "sync",
      kind: "generative",
      review: () => {
        throw new Error("fallo inmediato");
      },
    };
    const invalid = reviewer("invalid", async () => ({}) as never);
    const working = reviewer("ollama:fake", [
      { requirementId: "unrecognized:1", quote: providers },
    ]);
    const review = await runHybridReview(input(), [
      failing,
      throwsSynchronously,
      invalid,
      working,
    ]);
    assertMatchObject(review.reports, [
      { status: "failed", errorCode: "download", accepted: 0 },
      { status: "failed", errorCode: "unknown" },
      { status: "failed", errorCode: "invalid-output" },
      { status: "completed", accepted: 1 },
    ]);
    assertEqual(Object.keys(review.suggestions), ["unrecognized:1"]);
  });

  it("stops a reviewer that exceeds its time, cancels it and goes on", async () => {
    let signal: AbortSignal | undefined;
    const slow: Reviewer = {
      id: "slow",
      kind: "generative",
      timeoutMs: 20,
      review: ({ signal: received }) => {
        signal = received;
        return new Promise(() => {});
      },
    };
    const review = await runHybridReview(
      input(),
      [
        slow,
        reviewer("semantic:fake", [
          { requirementId: "concept:teamwork", quote: collaboration },
        ]),
      ],
      { timeoutMs: 60_000 },
    );
    assertMatchObject(review.reports, [
      { status: "timed-out" },
      { status: "completed", accepted: 1 },
    ]);
    assert.equal(signal?.aborted, true);
  });

  it("ignores a reviewer that fails after its time is over", async () => {
    const late = reviewer(
      "late",
      () =>
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("tarde")), 30),
        ),
      { timeoutMs: 5 },
    );
    const review = await runHybridReview(input(), [late]);
    assert.equal(review.reports[0].status, "timed-out");
    // Si la promesa rechazada quedara sin atender, Node haría fallar la prueba.
    await new Promise((resolve) => setTimeout(resolve, 60));
  });

  it("abandons the review: cancels the current reviewer and skips the rest", async () => {
    const controller = new AbortController();
    let secondCalled = false;
    const first: Reviewer = {
      id: "first",
      kind: "generative",
      review: () => {
        setTimeout(() => controller.abort(), 5);
        return new Promise(() => {});
      },
    };
    const second = reviewer("second", async () => {
      secondCalled = true;
      return [];
    });
    const review = await runHybridReview(input(), [first, second], {
      signal: controller.signal,
    });
    assertMatchObject(review.reports, [
      { status: "aborted" },
      { status: "aborted" },
    ]);
    assert.equal(secondCalled, false);
    assertEqual(review.suggestions, {});
  });

  it("runs nothing when the review was already abandoned or there are no reviewers", async () => {
    let called = false;
    const review = await runHybridReview(
      input(),
      [
        reviewer("semantic:fake", async () => {
          called = true;
          return [];
        }),
      ],
      { signal: AbortSignal.abort() },
    );
    assert.equal(called, false);
    assert.equal(review.reports[0].status, "aborted");
    assertEqual(await runHybridReview(input(), []), {
      suggestions: {},
      reports: [],
    });
  });

  it("runs reviewers one after another, in order", async () => {
    const events: string[] = [];
    const step = (id: string): Reviewer =>
      reviewer(id, async () => {
        events.push(`${id}:start`);
        await new Promise((resolve) => setTimeout(resolve, 5));
        events.push(`${id}:end`);
        return [];
      });
    await runHybridReview(input(), [step("a"), step("b")]);
    assertEqual(events, ["a:start", "a:end", "b:start", "b:end"]);
  });

  it("reports progress per reviewer with snapshots that later reviewers do not mutate", async () => {
    const progress: ReviewProgress[] = [];
    const review = await runHybridReview(
      input(),
      [
        reviewer("semantic:fake", [
          { requirementId: "concept:teamwork", quote: collaboration },
        ]),
        reviewer(
          "generative:fake",
          [{ requirementId: "concept:teamwork", quote: providers }],
          { kind: "generative" },
        ),
      ],
      { onProgress: (event) => progress.push(event) },
    );
    assertEqual(
      progress.map((event) =>
        event.phase === "reviewing" ? `reviewing:${event.kind}` : "reviewed",
      ),
      ["reviewing:embedding", "reviewed", "reviewing:generative", "reviewed"],
    );
    const first = progress[1];
    if (first.phase !== "reviewed") throw new Error("unexpected");
    assert.equal(first.review.suggestions["concept:teamwork"].length, 1);
    assert.equal(first.review.reports.length, 1);
    assert.equal(review.suggestions["concept:teamwork"].length, 2);
    assertEqual(progress[3], { phase: "reviewed", review });
  });

  it("does not report progress for reviewers skipped after an abort", async () => {
    const progress: ReviewProgress[] = [];
    await runHybridReview(input(), [reviewer("semantic:fake", [])], {
      signal: AbortSignal.abort(),
      onProgress: (event) => progress.push(event),
    });
    assertEqual(progress, []);
  });
});
