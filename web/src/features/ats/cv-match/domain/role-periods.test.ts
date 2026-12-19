import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertEqual,
  assertIncludes,
  assertMatchObject,
  itEach,
} from "../../testing/support.ts";
import { analyzeMatch } from "./analyze-match.ts";

// Puestos y empresas ficticios; no se usa una ontología ni equivalencias entre profesiones.
const referenceDate = new Date("2026-11-09T00:00:00Z");
const offer = "Requisitos\n- Más de 5 años de experiencia como Data Engineer.";
const analyze = (cv: string, job = offer) =>
  analyzeMatch(cv, job, { referenceDate });
const years = (result: ReturnType<typeof analyze>) =>
  result.requirements.find((i) => i.requirement.kind === "years")!;

describe("literal role and employment period association", () => {
  itEach([
    "Data Engineer · Empresa Ficticia · 01/2018 – 02/2024",
    "Data Engineer · Empresa Ficticia\n01/2018 – 02/2024",
  ])("credits only an explicitly associated literal title: %s", (jobs) => {
    const result = analyze(`EXPERIENCIA\n${jobs}`);
    assertMatchObject(years(result), {
      status: "supported",
      requirement: { role: "data engineer", comparison: "more-than" },
    });
    assertIncludes(years(result).reason, "73 meses");
    assertIncludes(years(result).reason, "incluido");
    assertIncludes(
      years(result)
        .evidence.map((e) => e.text)
        .join("\n"),
      "Data Engineer",
    );
    assert.equal(result.coverage.percentage, 100);
  });

  it("unites relevant periods without adding another role or double counting overlaps", () => {
    const result = analyze(
      "EXPERIENCIA\nData Engineer · A · 01/2018 – 01/2022\nData Engineer · B · 01/2020 – 02/2024\nData Analyst · C · 01/2010 – 01/2018",
    );
    assert.equal(years(result).status, "supported");
    assertIncludes(years(result).reason, "73 meses");
    assertIncludes(years(result).reason, "Data Analyst");
    assertIncludes(years(result).reason, "excluido");
    assertIncludes(years(result).reason, "2026-11");
    assert.equal(
      years(result).evidence.find((e) => e.text.includes("Data Analyst"))?.role,
      "mention",
    );
  });

  itEach([
    "Data Analyst · Empresa Ficticia · 01/2010 – 01/2024",
    "Senior Data Engineer · Empresa Ficticia · 01/2010 – 01/2024",
    "Colaboré con Data Engineer en un equipo ficticio · 01/2010 – 01/2024",
    "Data Engineer\nData Analyst\n01/2010 – 01/2024",
  ])(
    "does not infer relevance from a different, mentioned or displaced title: %s",
    (jobs) => {
      const result = analyze(`EXPERIENCIA\n${jobs}`);
      assert.equal(years(result).status, "mentioned");
      assertIncludes(years(result).reason, "0 meses");
      assertIncludes(years(result).reason, "excluido");
      assert.equal(result.coverage.percentage, 50);
    },
  );

  itEach([
    ["Más de", "01/2019 – 01/2024", "mentioned"],
    ["Al menos", "01/2019 – 01/2024", "supported"],
    ["Más de", "01/2019 – 02/2024", "supported"],
    ["Más de", "2018 – 2024", "mentioned"],
  ])(
    "keeps the threshold %s five years with dates %s",
    (word, range, status) => {
      const result = analyze(
        `EXPERIENCIA\nData Engineer · Empresa Ficticia · ${range}`,
        `Requisitos\n- ${word} 5 años de experiencia como Data Engineer.`,
      );
      assert.equal(years(result).status, status);
      assertIncludes(
        years(result).reason,
        word === "Más de" ? "superar" : "alcanzar",
      );
    },
  );

  it("does not use a generic declared duration to credit a role or a strict threshold", () => {
    const generic = analyze(
      "PERFIL\nTengo 10 años de experiencia profesional.",
    );
    assert.notEqual(years(generic).status, "supported");
    const exact = analyze(
      "PERFIL\nTengo 5 años de experiencia como Data Engineer.",
    );
    assert.equal(years(exact).status, "missing");
    assert.equal(
      years(analyze("PERFIL\nTengo 6 años de experiencia como Data Engineer."))
        .status,
      "supported",
    );
  });

  it("keeps role, general and technology durations distinct", () => {
    const cv =
      "EXPERIENCIA\nData Engineer · Empresa Ficticia · 01/2010 – 01/2024\nHABILIDADES\nKubernetes.";
    const result = analyze(
      cv,
      "Requisitos\n- Al menos 5 años de experiencia general.\n- Al menos 5 años de experiencia como Data Analyst.\n- Al menos 5 años de experiencia con Kubernetes.",
    );
    const durations = result.requirements.filter(
      (i) => i.requirement.kind === "years",
    );
    assertEqual(
      durations.map((i) => i.status),
      ["supported", "mentioned", "mentioned"],
    );
    assert.equal(new Set(durations.map((i) => i.requirement.id)).size, 3);
    assertIncludes(durations[2].reason, "01/2010");
    assert.equal(
      durations[2].evidence.every((e) => e.role !== "support"),
      true,
    );
  });

  itEach([
    ["Data Engineer · 01/2020 – 01/2022; Data Analyst · 01/2010 – 01/2020", 24],
    ["Data Engineer · 01/2020 – 01/2022 · Data Analyst · 01/2010 – 01/2020", 0],
    ["Data Engineer · 13/2020 – 01/2022 · Data Analyst · 01/2010 – 01/2020", 0],
  ])(
    "does not assign ambiguous multiple roles to all periods: %s",
    (line, months) => {
      const result = analyze(`EXPERIENCIA\n${line}`);
      assert.equal(years(result).status, "mentioned");
      assertIncludes(years(result).reason, `${months} meses`);
    },
  );

  it("does not read upper bounds as a minimum requirement or an exact CV duration", () => {
    const result = analyze(
      "EXPERIENCIA\nData Engineer · 01/2010 – 01/2024",
      "Requisitos\n- No más de 5 años de experiencia como Data Engineer.",
    );
    assert.equal(result.coverage.evaluated, 0);
    assertMatchObject(result.requirements[0], {
      status: "not-evaluable",
      requirement: { kind: "review" },
    });
    assert.equal(
      years(
        analyze(
          "PERFIL\nTengo no más de 6 años de experiencia como Data Engineer.",
        ),
      ).status,
      "mentioned",
    );
  });

  it("does not infer a complete title from a truncated role", () => {
    const result = analyze(
      "EXPERIENCIA\nData Engineer · 01/2010 – 01/2024",
      "Requisitos\n- Más de 5 años de experiencia como Data…",
    );
    assert.equal(years(result).status, "mentioned");
    assertIncludes(years(result).reason, "título completo");
    assert.notEqual(
      years(
        analyze(
          "PERFIL\nTengo 10 años de experiencia profesional.",
          "Requisitos\n- Más de 5 años de experiencia como Data…",
        ),
      ).status,
      "supported",
    );
  });

  it("does not transfer the larger general declaration into the role in a mixed sentence", () => {
    const result = analyze(
      "PERFIL\nTengo 10 años de experiencia general, pero solo 2 años de experiencia como Data Engineer.",
    );
    assert.equal(years(result).status, "mentioned");
    assert.notEqual(
      years(
        analyze(
          "PERFIL\nTengo 10 años de experiencia general y experiencia como Data Engineer.",
        ),
      ).status,
      "supported",
    );
  });

  itEach([
    ["más de", "supported"],
    ["al menos", "mentioned"],
  ])("honors an explicit CV lower bound %s five years", (word, status) => {
    const result = analyze(
      `PERFIL\nTengo ${word} 5 años de experiencia como Data Engineer.`,
    );
    assert.equal(years(result).status, status);
  });

  itEach([
    ["Más de", "missing"],
    ["Al menos", "supported"],
  ])("applies %s correctly to an explicit general duration", (word, status) => {
    const result = analyze(
      "PERFIL\nTengo 5 años de experiencia profesional.",
      `Requisitos\n- ${word} 5 años de experiencia profesional.`,
    );
    assert.equal(years(result).status, status);
  });
});
