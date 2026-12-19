import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertEqual,
  assertIncludes,
  assertMatchObject,
  assertNotIncludes,
  itEach,
} from "../../testing/support.ts";
import { analyzeMatch } from "./analyze-match.ts";
import { computeCoverage } from "./coverage.ts";
import { escoSynonyms } from "./esco-synonyms.ts";
import { skillCatalog } from "./skill-catalog.ts";
import { normalize, splitSentences } from "./text.ts";

// Mejoras deterministas de la v1.4. Todos los CV y ofertas son ficticios; la fecha fija evita que
// el reloj cambie los resultados.
const referenceDate = new Date("2026-11-08T00:00:00Z");
const analyze = (cv: string, offer: string) =>
  analyzeMatch(cv, offer, { referenceDate });
const requirement = (result: ReturnType<typeof analyze>, id: string) =>
  result.requirements.find((item) => item.requirement.id === id)!;

describe("work periods in more formats", () => {
  const offer = "Requisitos\n- 5 años de experiencia profesional.";

  itEach([
    ["ene. 2020 – ene. 2025", 60],
    ["Jan 2020 - Jan 2025", 60],
    ["January 2020 to January 2025", 60],
    ["enero de 2020 – enero de 2025", 60],
    ["Sept. 2020 – presente", 74],
    ["sep 2020 - present", 74],
    ["03/2021 – current", 68],
    ["2019 – la actualidad", 82],
  ])("reads «%s»", (range, months) => {
    const result = analyze(`EXPERIENCIA\nEmpresa Ficticia · ${range}`, offer);
    const years = requirement(result, "years:5:general");
    assertIncludes(years.reason, `${months} meses`);
    assertIncludes(
      years.evidence.map((item) => item.text),
      `Empresa Ficticia · ${range}`,
    );
  });

  it("keeps an abbreviated month and its year in the same sentence", () => {
    assertEqual(
      splitSentences(
        "Tiendas Ejemplo · ene. 2019 – actualidad. Atención al público.",
      ),
      ["Tiendas Ejemplo · ene. 2019 – actualidad.", "Atención al público."],
    );
    // Sin un año detrás, el punto sigue cerrando la frase.
    assertEqual(splitSentences("Turno de mar. Luego, tarde."), [
      "Turno de mar.",
      "Luego, tarde.",
    ]);
  });

  it("does not change the points of a period that was already read", () => {
    const before = analyze(
      "EXPERIENCIA\nEmpresa · enero 2020 – enero 2025",
      offer,
    );
    assertMatchObject(requirement(before, "years:5:general"), {
      status: "supported",
      contribution: { points: 1, weight: 2 },
    });
  });
});

describe("CV headings", () => {
  const offer = "Requisitos\n- Experiencia con React.";

  itEach([
    "E X P E R I E N C I A",
    "E X P E R I E N C I A   L A B O R A L",
    "Work history",
    "Professional background",
  ])("recognizes «%s» as the experience section", (heading) => {
    const result = analyze(
      `${heading}\nDesarrollé interfaces con React para una tienda en línea.`,
      offer,
    );
    assertIncludes(result.cvChecks.sections, "experience");
    assert.equal(requirement(result, "concept:react").status, "supported");
  });

  itEach([
    "Core competencies",
    "Tech stack",
    "Language skills",
    "Personal projects",
  ])("recognizes «%s» as a heading", (heading) => {
    const result = analyze(`${heading}\nTexto ficticio de la sección.`, offer);
    assertNotIncludes(result.cvChecks.sections, "header");
  });

  it("does not join a line of ordinary short words", () => {
    const result = analyze("Y o\nTexto ficticio.", offer);
    assertEqual(result.cvChecks.sections, ["header"]);
  });
});

describe("ESCO synonyms", () => {
  it("accepts a reviewed ESCO synonym and says so in the evidence", () => {
    const result = analyze(
      "Experiencia\nDesarrollé servicios en C Sharp para la facturación de una empresa ficticia.",
      "Requisitos\n- Experiencia con C#.",
    );
    const csharp = requirement(result, "concept:csharp");
    assert.equal(csharp.status, "supported");
    assert.equal(csharp.evidence[0].escoSynonym, "C Sharp");
  });

  it("does not mark the usual name of a concept as a synonym", () => {
    const result = analyze(
      "Experiencia\nDesarrollé servicios en C# para la facturación de una empresa ficticia.",
      "Requisitos\n- Experiencia con C#.",
    );
    assert.equal(
      requirement(result, "concept:csharp").evidence[0].escoSynonym,
      undefined,
    );
  });

  it("recognizes an ESCO synonym in the offer as the same concept", () => {
    const result = analyze(
      "Habilidades\nTrabajo en equipo.",
      "Requisitos\n- Capacidad para trabajar en equipos multidisciplinares.",
    );
    assert.equal(requirement(result, "concept:teamwork").status, "mentioned");
  });

  it("keeps ambiguous ESCO labels out of the catalog", () => {
    const aliases = skillCatalog.flatMap((concept) =>
      concept.aliases.map(normalize),
    );
    for (const rejected of [
      "mocha",
      "sequel",
      "ml",
      "angularjs",
      "jenkins",
      "source control",
    ]) {
      assertNotIncludes(aliases, rejected);
    }
  });

  it("adds each ESCO label once and to a single concept", () => {
    const owners = new Map<string, string>();
    for (const concept of skillCatalog) {
      for (const alias of concept.aliases.map(normalize)) {
        assert.equal(owners.get(alias) ?? concept.id, concept.id);
        owners.set(alias, concept.id);
      }
    }
    for (const [id, { labels }] of Object.entries(escoSynonyms)) {
      const concept = skillCatalog.find((item) => item.id === id)!;
      assertEqual(
        concept.esco?.labels,
        labels.filter((label) => concept.aliases.includes(label)),
      );
    }
  });
});

describe("informative partial evidence", () => {
  it("reports a lower language level without changing its status or points", () => {
    const result = analyze("Idiomas\nInglés B1.", "Requisitos\n- Inglés B2.");
    assertMatchObject(requirement(result, "language:en:B2"), {
      status: "missing",
      contribution: { points: 0, weight: 2 },
      partial: { achieved: "B1", required: "B2" },
    });
  });

  it("reports fewer declared years without changing their status or points", () => {
    const result = analyze(
      "Experiencia\n2 años de experiencia con React en una agencia ficticia.",
      "Requisitos\n- 3 años de experiencia con React.",
    );
    assertMatchObject(requirement(result, "years:3:react"), {
      status: "missing",
      contribution: { points: 0, weight: 2 },
      partial: { achieved: "2 años", required: "3 años" },
    });
  });

  it("reports dated periods that add up to less than required", () => {
    const result = analyze(
      "EXPERIENCIA\nEmpresa Ficticia · enero 2023 – enero 2025",
      "Requisitos\n- 5 años de experiencia profesional.",
    );
    assertMatchObject(requirement(result, "years:5:general"), {
      status: "mentioned",
      partial: { achieved: "24 meses", required: "60 meses" },
    });
  });

  it("does not report a mere mention as partial evidence", () => {
    const result = analyze(
      "Habilidades\nReact.",
      "Requisitos\n- 3 años de experiencia con React.",
    );
    assert.equal(requirement(result, "years:3:react").partial, undefined);
  });

  it("leaves the coverage exactly as it is without the partial evidence", () => {
    const result = analyze(
      "Idiomas\nInglés B1.\nExperiencia\n2 años de experiencia con React en una agencia.",
      "Requisitos\n- Inglés B2.\n- 3 años de experiencia con React.",
    );
    assert.equal(result.requirements.filter((item) => item.partial).length, 2);
    const withoutPartial = result.requirements.map(
      // Se desestructura `partial` solo para descartarlo de cada requisito.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      ({ partial: _partial, ...item }) => item,
    );
    assertEqual(computeCoverage(withoutPartial), result.coverage);
  });
});
