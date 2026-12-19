import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analyzeMatch } from "../../cv-match/domain/analyze-match.ts";
import type { AnalysisResult } from "../../cv-match/domain/types.ts";
import { reviewAnalysis, reviewCv } from "../../testing/review-fixtures.ts";
import { semanticCases, semanticCvs } from "../../testing/semantic-corpus.ts";
import { assertEqual } from "../../testing/support.ts";
import { runHybridReview } from "../domain/hybrid-review.ts";
import {
  e5EmbeddingModel,
  type EmbeddingModel,
  type Embeddings,
} from "./embedding-model.ts";
import { createSemanticReviewer } from "./semantic-reviewer.ts";

/*
Modelo simulado con la escala comprimida de e5: todos los vectores comparten una componente y
cada tema añade su propio eje. Dos textos sin tema rondan 0,89; con temas distintos, 0,8; con el
mismo tema, 1.
*/
const topics = [/equipo|colabor/i, /proveedor/i];

function embed(texts: string[]): Embeddings {
  const dimensions = topics.length + 1;
  const vectors = new Float32Array(texts.length * dimensions);
  texts.forEach((text, row) => {
    const vector = [1, ...topics.map((topic) => (topic.test(text) ? 0.5 : 0))];
    const norm = Math.hypot(...vector);
    vector.forEach((value, d) => {
      vectors[row * dimensions + d] = value / norm;
    });
  });
  return { vectors, dimensions };
}

function fakeModel() {
  const calls: { role: "query" | "passage"; texts: string[] }[] = [];
  const model: EmbeddingModel = {
    id: "fake-model",
    embedQueries: async (texts) => {
      calls.push({ role: "query", texts });
      return embed(texts);
    },
    embedPassages: async (texts) => {
      calls.push({ role: "passage", texts });
      return embed(texts);
    },
  };
  return { model, calls };
}

const review = (
  reviewer: ReturnType<typeof createSemanticReviewer>,
  analysis = reviewAnalysis(),
) =>
  reviewer.review({
    analysis,
    cvText: reviewCv,
    signal: new AbortController().signal,
  });

describe("semantic reviewer", () => {
  it("proposes the CV sentence that stands out for each unsupported requirement", async () => {
    const reviewer = createSemanticReviewer(fakeModel().model);
    assert.equal(reviewer.id, "semantic:fake-model");
    assert.equal(reviewer.kind, "embedding");
    assertEqual(await review(reviewer), [
      {
        requirementId: "concept:teamwork",
        quote:
          "Colaboré a diario con diseño y producto para priorizar las mejoras de la web.",
        section: "experience",
      },
      {
        requirementId: "unrecognized:1",
        quote:
          "Coordiné a tres proveedores externos de logística para cumplir los plazos de entrega.",
        section: "experience",
      },
    ]);
  });

  it("never asks the model about technologies or supported requirements", async () => {
    const { model, calls } = fakeModel();
    await review(createSemanticReviewer(model));
    assertEqual(calls[0], {
      role: "query",
      texts: ["Trabajo en equipo", "Capacidad para gestionar proveedores."],
    });
  });

  it("does not call the model when nothing needs a review", async () => {
    const { model, calls } = fakeModel();
    const analysis = analyzeMatch(
      reviewCv,
      "Requisitos\n- Experiencia con React.",
    );
    assertEqual(await review(createSemanticReviewer(model), analysis), []);
    assert.equal(calls.length, 0);
  });

  it("stops between the two model calls when it is cancelled", async () => {
    const controller = new AbortController();
    let passagesCalled = false;
    const model: EmbeddingModel = {
      id: "fake-model",
      embedQueries: async (texts) => {
        controller.abort();
        return embed(texts);
      },
      embedPassages: async (texts) => {
        passagesCalled = true;
        return embed(texts);
      },
    };
    await assert.rejects(
      createSemanticReviewer(model).review({
        analysis: reviewAnalysis(),
        cvText: reviewCv,
        signal: controller.signal,
      }),
    );
    assert.equal(passagesCalled, false);
  });

  it("adds the e5 prefixes to requirements and CV sentences", async () => {
    const received: string[][] = [];
    const model = e5EmbeddingModel({
      embed: async (texts) => {
        received.push(texts);
        return embed(texts);
      },
    });
    assert.equal(model.id, "multilingual-e5-small");
    await model.embedQueries(["Trabajo en equipo"]);
    await model.embedPassages(["Colaboré con diseño."]);
    assertEqual(received, [
      ["query: Trabajo en equipo"],
      ["passage: Colaboré con diseño."],
    ]);
  });

  it("only quotes literal CV text: every proposal on the corpus passes the hybrid review", async () => {
    // Reglas que proponen casi todo, para comprobar el máximo de frases posible.
    const reviewer = createSemanticReviewer(fakeModel().model, {
      floor: -1,
      margin: -1,
      maxPerRequirement: 50,
    });
    let accepted = 0;
    for (const [cv, cvText] of Object.entries(semanticCvs)) {
      const cases = semanticCases.filter((item) => item.cv === cv);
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
      } as unknown as AnalysisResult;
      const { reports } = await runHybridReview({ analysis, cvText }, [
        reviewer,
      ]);
      assert.equal(reports[0].status, "completed");
      assertEqual(reports[0].rejected, {
        "unknown-requirement": 0,
        "already-supported": 0,
        "quote-not-in-cv": 0,
        duplicate: 0,
      });
      accepted += reports[0].accepted;
    }
    assert.ok(accepted > 100, `${accepted} propuestas`);
  });
});
