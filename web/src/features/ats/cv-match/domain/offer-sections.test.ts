import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertContainsEqual,
  assertEqual,
  assertIncludes,
  assertMatchObject,
  assertNotIncludes,
  itEach,
} from "../../testing/support.ts";
import { analyzeMatch } from "./analyze-match.ts";
import { extractOfferRequirements } from "./offer-requirements.ts";
import { sampleOffer } from "../../testing/sample-texts.ts";

import {
  listWithoutHeadingsOffer,
  paragraphOffer,
  structuredOffer,
  subheadingsOffer,
  unknownHeadingOffer,
} from "../../testing/offer-fixtures.ts";

// All job offers and CVs in this file are fictional.

/** `id [importance]` of every requirement, in order. */
function summary(offer: string) {
  return extractOfferRequirements(offer).map(
    (item) => `${item.id} [${item.importance}]`,
  );
}

function requirement(offer: string, id: string) {
  return extractOfferRequirements(offer).find((item) => item.id === id);
}

describe("offer with headings", () => {
  it("keeps only the requirements, the job description and what it cannot classify", () => {
    assertEqual(summary(structuredOffer), [
      "review:1 [unclassified]",
      "concept:typescript [required]",
      "years:3:typescript [required]",
      "any-of:react|vue [required]",
      "unrecognized:1 [required]",
      "concept:docker [preferred]",
      "concept:kubernetes [preferred]",
      "unrecognized:2 [preferred]",
    ]);
    // Desde la v1.7 las alternativas se puntúan como un solo requisito.
    assertMatchObject(requirement(structuredOffer, "any-of:react|vue"), {
      kind: "any-of",
      conceptIds: ["react", "vue"],
      openEnded: false,
      label: "React o Vue",
      sources: ["Experiencia con React o Vue."],
    });
  });

  it("does not take the integrations of the product for requirements", () => {
    assert.equal(requirement(structuredOffer, "concept:figma"), undefined);
    assert.equal(requirement(structuredOffer, "concept:jira"), undefined);
  });

  it("traces a requirement only to the sentences that ask for it", () => {
    assertEqual(requirement(structuredOffer, "concept:docker")?.sources, [
      "Docker y Kubernetes.",
    ]);
  });

  it("holds a sentence about how the company works for review instead of scoring it", () => {
    assertEqual(requirement(structuredOffer, "review:1"), {
      kind: "review",
      id: "review:1",
      label:
        "Desplegamos todos los servicios con Docker sobre infraestructura propia.",
      importance: "unclassified",
      sources: [
        "Desplegamos todos los servicios con Docker sobre infraestructura propia.",
      ],
      cause: "company-practice",
      heading: null,
    });
  });

  it("ignores culture, benefits and how to apply, headings included", () => {
    const labels = extractOfferRequirements(structuredOffer).map(
      (item) => item.label,
    );
    assert.equal(requirement(structuredOffer, "concept:python"), undefined);
    assert.equal(
      requirement(structuredOffer, "concept:communication"),
      undefined,
    );
    assertNotIncludes(labels, "Por qué unirte a Nubaria");
    assertNotIncludes(labels, "Cómo aplicar");
    assertNotIncludes(labels, "Envía tu CV en PDF y un enlace a tu portfolio.");
  });

  itEach([
    ["Ubicación:\n- Madrid, con Docker en la oficina."],
    ["Nuestra cultura\n- Compartimos lo que aprendemos sobre AWS."],
    ["El producto\n- Una aplicación hecha con React."],
    ["¿Por qué unirte?\n- Formación en Kubernetes."],
    ["How to apply\n- Send your CV and your Python projects."],
  ])("ignores a section that is not about the candidate: %j", (section) => {
    assertEqual(summary(`Requisitos\n- Experiencia con Git.\n\n${section}`), [
      "concept:git [required]",
    ]);
  });

  it("reads a profile heading as a requirements list without a stated importance", () => {
    assertEqual(
      summary(
        "Funciones\n- Mantener la web.\n\nTu perfil\n- Experiencia con Vue.",
      ),
      ["concept:vue [unclassified]"],
    );
  });
});

describe("unknown headings", () => {
  it("holds the sentences of an unknown section for review instead of scoring them", () => {
    assertEqual(summary(unknownHeadingOffer), [
      "concept:react [required]",
      "review:1 [unclassified]",
      "review:2 [unclassified]",
      "concept:aws [preferred]",
    ]);
  });

  it("records the unknown heading of a sentence held for review", () => {
    assertMatchObject(requirement(unknownHeadingOffer, "review:1"), {
      label: "Docker.",
      cause: "unknown-section",
      heading: "Lo que te hará destacar",
    });
  });

  it("does not let an unknown heading extend the importance of the previous section", () => {
    assert.equal(requirement(unknownHeadingOffer, "concept:docker"), undefined);
    assert.equal(
      requirement(unknownHeadingOffer, "concept:kubernetes"),
      undefined,
    );
  });

  it("keeps a requirement that states its importance under an unknown heading", () => {
    assert.equal(
      requirement(unknownHeadingOffer, "concept:aws")?.importance,
      "preferred",
    );
  });

  it("leaves out a benefit under an unknown heading", () => {
    assert.equal(requirement(unknownHeadingOffer, "concept:python"), undefined);
    assertNotIncludes(
      extractOfferRequirements(unknownHeadingOffer).map((item) => item.label),
      "Formación continua en Python.",
    );
  });

  it("keeps topic subheadings inside a requirements list", () => {
    assertEqual(summary(subheadingsOffer), [
      "concept:react [required]",
      "concept:typescript [required]",
      "concept:node [required]",
      "language:en:B2 [required]",
    ]);
  });

  it("does not change the reading before the first known heading", () => {
    assertEqual(summary("Lo que te hará destacar\n- Docker."), [
      "concept:docker [unclassified]",
    ]);
  });

  it("does not take a short line of a paragraph for a heading", () => {
    const offer =
      "Requisitos\n- Experiencia con React.\nBuen ambiente de equipo\nUsarás Docker a diario.";
    assert.equal(requirement(offer, "concept:docker")?.importance, "required");
  });
});

describe("offer without headings", () => {
  it("separates the requirements of a single paragraph from the rest of the offer", () => {
    assertEqual(summary(paragraphOffer), [
      "concept:react [unclassified]",
      "concept:typescript [unclassified]",
      "concept:docker [preferred]",
      "review:1 [unclassified]",
    ]);
    assertEqual(requirement(paragraphOffer, "review:1")?.sources, [
      "Trabajamos con Kubernetes en todos los entornos.",
    ]);
  });

  it("reads a list introduced by a sentence and leaves out the benefits after it", () => {
    assertEqual(summary(listWithoutHeadingsOffer), [
      "concept:node [unclassified]",
      "concept:postgresql [unclassified]",
      "language:en:B2 [unclassified]",
    ]);
  });

  it("keeps a sentence about the company when it also asks something of the candidate", () => {
    assertEqual(summary("Somos una startup que busca experiencia con React."), [
      "concept:react [unclassified]",
    ]);
  });

  it("keeps a stated importance in a sentence about the company", () => {
    assertEqual(
      summary("Usamos Docker, así que se valorará experiencia con él."),
      ["concept:docker [preferred]"],
    );
  });
});

describe("sentences held for review in the analysis", () => {
  const cv = `Ana Pérez
ana@example.com

EXPERIENCIA
- Desarrollé con React una aplicación de reservas usada por 2.000 clientes.`;
  const result = analyzeMatch(cv, unknownHeadingOffer);
  const reviewItems = result.requirements.filter(
    (item) => item.requirement.kind === "review",
  );

  it("leaves them out of the coverage", () => {
    assertEqual(
      reviewItems.map((item) => [item.status, item.contribution]),
      [
        ["not-evaluable", null],
        ["not-evaluable", null],
      ],
    );
    assertMatchObject(result.coverage, {
      earned: 2,
      possible: 3,
      evaluated: 2,
      notEvaluated: 2,
    });
  });

  it("explains why each one is not scored", () => {
    assertIncludes(reviewItems[0].reason, "«Lo que te hará destacar»");
    const practice = analyzeMatch(cv, paragraphOffer).requirements.find(
      (item) => item.requirement.kind === "review",
    );
    assertIncludes(practice?.reason, "describe cómo trabaja la empresa");
  });

  it("asks the user to review them", () => {
    assertContainsEqual(result.recommendations, {
      kind: "review-sentences",
      message:
        "JobRadar no sabe si 2 frases de la oferta son requisitos. Revísalas tú: no cuentan en el porcentaje.",
    });
  });
});

describe("offers that the change does not affect", () => {
  it("reads the sample offer of the app exactly as before", () => {
    assertEqual(summary(sampleOffer), [
      "concept:react [required]",
      "concept:figma [unclassified]",
      "concept:accessibility [unclassified]",
      "years:3:react [required]",
      "concept:typescript [required]",
      "concept:docker [required]",
      "language:en:B2 [required]",
      "education:bachelor [required]",
      "unrecognized:1 [required]",
      "concept:unit-testing [preferred]",
      "concept:python [ambiguous]",
      "concept:ci-cd [preferred]",
      "concept:kubernetes [preferred]",
    ]);
  });
});
