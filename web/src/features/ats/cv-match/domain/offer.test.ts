import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertEqual,
  assertIncludes,
  assertMatchObject,
  itEach,
  objectContaining,
} from "../../testing/support.ts";
import { extractOfferRequirements } from "./offer-requirements.ts";
import { skillCatalog, type SkillConcept } from "./skill-catalog.ts";

// All job offers in this file are fictional.

function requirementsOf(
  offer: string,
  catalog: readonly SkillConcept[] = skillCatalog,
) {
  return extractOfferRequirements(offer, catalog);
}

function requirement(offer: string, id: string) {
  return requirementsOf(offer).find((item) => item.id === id);
}

describe("offer requirement importance", () => {
  it("treats concepts under a requirements heading as required", () => {
    assert.equal(
      requirement("Requisitos\n- Experiencia con React.", "concept:react")
        ?.importance,
      "required",
    );
  });

  it('treats a "desirable requirements" heading as preferred', () => {
    assert.equal(
      requirement("Requisitos deseables:\n- Docker", "concept:docker")
        ?.importance,
      "preferred",
    );
  });

  it('does not let "imprescindible" inside a "Se valorará" section make a requirement required', () => {
    const offer = "Se valorará\n- Imprescindible: experiencia con AWS.";
    assert.equal(requirement(offer, "concept:aws")?.importance, "ambiguous");
  });

  it('marks "valorable" inside a requirements section as ambiguous', () => {
    const offer = "Requisitos\n- Docker (valorable).";
    assert.equal(requirement(offer, "concept:docker")?.importance, "ambiguous");
  });

  it("uses a line marker when the section does not classify the line", () => {
    const offer = "Funciones\n- Imprescindible manejar Docker a diario.";
    assert.equal(requirement(offer, "concept:docker")?.importance, "required");
  });

  it('reads "no es imprescindible, pero se valorará" as preferred', () => {
    const offer =
      "No es imprescindible, pero se valorará experiencia con Docker.";
    assert.equal(requirement(offer, "concept:docker")?.importance, "preferred");
  });

  it("retains a negated demand for review instead of scoring it as a requirement", () => {
    const offer = "Requisitos\n- No es necesario saber Java.";
    assert.equal(requirement(offer, "concept:java"), undefined);
    assertMatchObject(requirement(offer, "review:1"), {
      kind: "review",
      cause: "requirement-wording",
      sources: ["No es necesario saber Java."],
    });
  });

  itEach(["Perfil", "Requisitos"])(
    "reads explicit importance per clause under %s without changing the literal source",
    (heading) => {
      const sentence = "Imprescindible SQL y valorable Docker.";
      const result = requirementsOf(`${heading}\n- ${sentence}`);
      assertEqual(
        result.map((item) => [item.id, item.importance]),
        [
          ["concept:sql", "required"],
          ["concept:docker", "preferred"],
        ],
      );
      assert.equal(
        result.every((item) => item.sources[0] === sentence),
        true,
      );
    },
  );

  itEach([
    "Imprescindible y valorable Docker.",
    "No se requiere Docker, pero Kubernetes.",
    "Imprescindible Docker y valorable Docker.",
    "No se requiere Docker, pero sí Docker.",
    "Imprescindible SQL y valorable Docker, pero no Git.",
  ])(
    "does not invent a score when the demand cannot be assigned safely: %s",
    (sentence) => {
      const result = requirementsOf(`Requisitos\n- ${sentence}`);
      assert.equal(result.length, 1);
      assertMatchObject(result[0], {
        kind: "review",
        cause: "requirement-wording",
        sources: [sentence],
      });
    },
  );

  it("marks a concept required in one section and desirable in another as ambiguous", () => {
    const offer =
      "Requisitos\n- Docker.\n\nSe valorará\n- Experiencia con Docker en producción.";
    const docker = requirement(offer, "concept:docker");
    assert.equal(docker?.importance, "ambiguous");
    assertEqual(docker?.sources, [
      "Docker.",
      "Experiencia con Docker en producción.",
    ]);
  });

  it("keeps a requirement required when the job description also mentions it", () => {
    const offer =
      "Funciones\n- Mantener servicios en Docker.\n\nRequisitos\n- Docker.";
    assert.equal(requirement(offer, "concept:docker")?.importance, "required");
  });

  it("leaves concepts outside any heading unclassified", () => {
    assert.equal(
      requirement("Buscamos a alguien con Python.", "concept:python")
        ?.importance,
      "unclassified",
    );
  });

  it("ignores company and benefits sections", () => {
    const offer =
      "Sobre nosotros\nUsamos Docker en todos los equipos.\n\nOfrecemos\n- Formación en AWS.";
    assertEqual(requirementsOf(offer), []);
  });

  it("does not treat a short line with a concept as a heading", () => {
    const offer = "Experiencia valorable en Docker\nOtra línea";
    assert.equal(requirement(offer, "concept:docker")?.importance, "preferred");
  });
});

describe("offer requirement extraction", () => {
  itEach([
    ["Requisitos", "Dominio de la herramienta Lince.", "unrecognized"],
    ["Requisitos\n- React.\nTu próximo reto:", "Docker.", "review"],
    ["", "Usamos React para las aplicaciones.", "review"],
  ])(
    "deduplicates repeated unscored sentences under %j and retains literal sources",
    (heading, sentence, kind) => {
      const variant = sentence
        .toUpperCase()
        .replace(/ /g, "  ")
        .replace(/\.$/, "");
      const result = requirementsOf(
        `${heading}\n- ${sentence}\n- ${sentence}\n- ${variant}`,
      );
      const items = result.filter((item) => item.kind === kind);
      assert.equal(items.length, 1);
      assertEqual(items[0].sources, [sentence, variant]);
      assert.equal(items[0].label, sentence);
    },
  );

  it("does not turn a required clause under a preferred heading into a scored obligation", () => {
    const sentence = "Imprescindible SQL y valorable Docker.";
    const result = requirementsOf(`Se valorará\n- ${sentence}`);
    assertEqual(
      result.map((item) => [item.kind, item.importance]),
      [
        ["review", "ambiguous"],
        ["concept", "preferred"],
      ],
    );
    assertMatchObject(result[0], {
      cause: "requirement-wording",
      label: "Imprescindible SQL",
      sources: [sentence],
    });
  });

  it("keeps different unknown meanings, importance and review headings separate", () => {
    const result = requirementsOf(`Requisitos
- Dominio de Lince.
- Conocimientos de Lince.
Se valorará
- Dominio de Lince.
Tu próximo reto:
- Docker.
Nuestro entorno futuro:
- Docker.`);
    assertEqual(
      result.map((item) => [item.kind, item.importance]),
      [
        ["unrecognized", "required"],
        ["unrecognized", "required"],
        ["unrecognized", "preferred"],
        ["review", "unclassified"],
        ["review", "unclassified"],
      ],
    );
    assertEqual(
      result
        .filter((item) => item.kind === "review")
        .map((item) => item.heading),
      ["Tu próximo reto", "Nuestro entorno futuro"],
    );
  });

  it("keeps a minimum-years abbreviation in the requirement and preserves its source", () => {
    const sentence = "Experiencia mín. de 3 años con React.";
    const result = requirementsOf(`Requisitos\n- ${sentence}`);
    assertEqual(
      result.map((item) => item.id),
      ["concept:react", "years:3:react"],
    );
    assert.equal(
      result.every((item) => item.sources[0] === sentence),
      true,
    );
  });

  it("still separates independent sentences rather than borrowing experience from another one", () => {
    const result = requirementsOf(
      "Requisitos\n- Experiencia con React. 3 años en una empresa ficticia.",
    );
    assertEqual(
      result.map((item) => item.id),
      ["concept:react", "unrecognized:1"],
    );
    assertEqual(result[0].sources, ["Experiencia con React."]);
  });

  itEach(["Inglés C1 y francés B1.", "C1 de inglés y B1 de francés."])(
    "assigns each explicit coordinated language level to its own language: %s",
    (sentence) => {
      const result = requirementsOf(`Requisitos\n- ${sentence}`);
      assertEqual(
        result.map((item) => item.id),
        ["language:en:C1", "language:fr:B1"],
      );
      assert.equal(
        result.every((item) => item.sources[0] === sentence),
        true,
      );
    },
  );

  itEach([
    ["Inglés y francés B2.", ["language:en:B2", "language:fr:B2"]],
    ["Inglés oral y escrito B2.", ["language:en:B2"]],
  ])(
    "does not split a shared level or skills within one language: %s",
    (sentence, ids) => {
      assertEqual(
        requirementsOf(`Requisitos\n- ${sentence}`).map((item) => item.id),
        ids,
      );
    },
  );

  it("keeps the original sentence of the offer as the source", () => {
    const offer =
      "Requisitos\n- Experiencia con React y TypeScript.\n- Otra cosa.";
    const react = requirement(offer, "concept:react");
    assertEqual(react?.sources, ["Experiencia con React y TypeScript."]);
    assertIncludes(offer, react?.sources[0]);
  });

  it("reports unrecognized lines of requirement sections without guessing their meaning", () => {
    const offer =
      "Requisitos\n- Capacidad para adaptarse a entornos cambiantes.";
    assertEqual(requirementsOf(offer), [
      objectContaining({
        kind: "unrecognized",
        label: "Capacidad para adaptarse a entornos cambiantes.",
        importance: "required",
      }),
    ]);
  });

  it("does not report unrecognized lines of description sections", () => {
    assertEqual(
      requirementsOf(
        "Funciones\n- Trabajarás con un equipo de cinco personas.",
      ),
      [],
    );
  });

  it("detects languages with a CEFR level", () => {
    assertMatchObject(
      requirement("Requisitos\n- Inglés B2 o superior.", "language:en:B2"),
      {
        kind: "language",
        languageId: "en",
        level: "B2",
        importance: "required",
      },
    );
  });

  it("keeps a language level that is not on the CEFR scale as text", () => {
    assertMatchObject(
      requirement("Requisitos\n- Nivel alto de inglés.", "language:en"),
      {
        level: null,
        levelText: "alto",
      },
    );
  });

  it("detects the education level", () => {
    const offer = "Requisitos\n- Grado en Ingeniería Informática o similar.";
    assertMatchObject(requirement(offer, "education:bachelor"), {
      kind: "education",
      level: "bachelor",
    });
  });

  it("does not read a team name as an education requirement", () => {
    const offer =
      "Funciones\n- Colaborar con el equipo de ingeniería en tareas de React.";
    assertEqual(
      requirementsOf(offer).map((item) => item.id),
      ["concept:react"],
    );
  });

  it("detects minimum years of experience together with the related concept", () => {
    const offer = "Requisitos\n- Al menos 3 años de experiencia con React.";
    const ids = requirementsOf(offer).map((item) => item.id);
    assertEqual(ids, ["concept:react", "years:3:react"]);
    assertMatchObject(requirement(offer, "years:3:react"), {
      years: 3,
      conceptIds: ["react"],
    });
  });

  it("matches labels without case or accents", () => {
    assert.notEqual(
      requirement("REQUISITOS\n- integracion continua", "concept:ci-cd"),
      undefined,
    );
    assert.notEqual(
      requirement("Requisitos\n- Inglés C1", "language:en:C1"),
      undefined,
    );
  });

  it("does not match a shorter label inside a longer one", () => {
    const ids = requirementsOf("Requisitos\n- React Native").map(
      (item) => item.id,
    );
    assertEqual(ids, ["concept:react-native"]);
  });

  it("does not match a label inside another word", () => {
    assertEqual(
      requirementsOf("Requisitos\n- JavaScript").map((item) => item.id),
      ["concept:javascript"],
    );
  });

  it("accepts an extended catalog", () => {
    const catalog = [
      ...skillCatalog,
      {
        id: "sap",
        kind: "skill",
        label: "SAP",
        aliases: ["sap"],
      } satisfies SkillConcept,
    ];
    assert.equal(
      requirementsOf("Requisitos\n- Experiencia con SAP.", catalog)[0]?.id,
      "concept:sap",
    );
  });
});
