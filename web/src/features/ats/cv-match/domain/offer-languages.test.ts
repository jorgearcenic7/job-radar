import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  arrayContaining,
  assertEqual,
  assertMatchObject,
  assertNotEqual,
  assertNotIncludes,
  describeEach,
  itEach,
} from "../../testing/support.ts";
import { analyzeMatch } from "./analyze-match.ts";
import { extractOfferRequirements } from "./offer-requirements.ts";

/*
Ofertas en inglés y en español copiadas sin viñetas, como quedan al copiar de muchas webs. Una
sección excluida al principio («Why join us?», «¿Por qué unirte?») no debe tragarse el resto de
la oferta. Empresas y datos ficticios.
*/
const englishOffer = `Data Engineer
Sample Shipping Co. is the leading provider of e-commerce shipping software.
Why join us?
We are a remote-first company with a culture of ownership.
What You'll Do
Design, build and maintain scalable data pipelines using Python and SQL.
What You’ll Bring
3+ years of experience as a Data Engineer.
Strong proficiency in Python and SQL.
Hands-on experience with Spark or dbt.
Experience with cloud platforms such as AWS or Azure.
Bonus Points
Experience with Docker.
Pay Range
Competitive salary with Kubernetes training budget.`;

const spanishOffer = `Ingeniero/a de Datos
Empresa Ficticia S.L. es líder en software logístico.
¿Por qué unirte?
Somos una empresa en remoto con una cultura de autonomía.
Lo que harás
Diseñar y mantener flujos de datos con Python y SQL.
Lo que buscamos
3 años de experiencia como ingeniero de datos.
Dominio de Python y SQL.
Experiencia con Spark o dbt.
Experiencia con AWS o Azure.
Se valorará
Experiencia con Docker.
Ofrecemos
Salario competitivo y formación en Kubernetes.`;

const summary = (offer: string) =>
  extractOfferRequirements(offer).map((requirement) => ({
    id: requirement.id,
    importance: requirement.importance,
    ...(requirement.kind === "review" && { cause: requirement.cause }),
  }));

describeEach([
  ["English", englishOffer],
  ["Spanish", spanishOffer],
])("%s offer without bullets", (_language, offer) => {
  const requirements = summary(offer);
  const ids = requirements.map((item) => item.id);

  it("keeps the requirements after an excluded section", () => {
    assertEqual(ids, arrayContaining(["concept:python", "concept:sql"]));
    // En español se reconoce además el puesto literal («como ingeniero de datos»).
    assert.equal(
      ids.some((id) => id.startsWith("years:3:")),
      true,
    );
  });

  // «Spark o dbt» es un grupo cerrado; «such as AWS or Azure» pone ejemplos y admite otros.
  it("scores explicit alternatives as single groups", () => {
    assertEqual(ids, arrayContaining(["any-of:spark|dbt"]));
    assert.equal(
      ids.some((id) => id.startsWith("any-of:aws|azure")),
      true,
    );
    assertNotEqual(ids, arrayContaining(["concept:spark", "concept:aws"]));
  });

  it("marks the optional block as preferred", () => {
    assert.equal(
      requirements.find((item) => item.id === "concept:docker")?.importance,
      "preferred",
    );
  });

  it("ignores benefits and salary", () => {
    assertNotIncludes(ids, "concept:kubernetes");
  });

  it("evaluates against the CV evidence only", () => {
    const result = analyzeMatch(
      "Experience\nBuilt data pipelines in Python and SQL for a fictitious retailer.",
      offer,
    );
    const status = (id: string) =>
      result.requirements.find((r) => r.requirement.id === id)?.status;
    assert.equal(status("concept:python"), "supported");
    assert.equal(status("concept:sql"), "supported");
    assert.equal(status("concept:docker"), "missing");
  });
});

describe("English headings", () => {
  itEach([
    ["What You'll Need", "required"],
    ["Must-haves", "required"],
    ["Nice-to-haves", "preferred"],
    ["About the role", "unclassified"],
  ])("reads «%s»", (heading, importance) => {
    const [python] = extractOfferRequirements(
      `${heading}\nExperience with Python.`,
    );
    assertMatchObject(python, { id: "concept:python", importance });
  });

  it("recognizes common data tools", () => {
    const ids = extractOfferRequirements(
      "Requirements\nExperience with Databricks.\nExperience with Airflow.\nExperience with Snowflake.",
    ).map((item) => item.id);
    assertEqual(ids, [
      "concept:databricks",
      "concept:airflow",
      "concept:snowflake",
    ]);
  });
});
