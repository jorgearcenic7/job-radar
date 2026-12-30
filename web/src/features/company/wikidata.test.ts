import assert from "node:assert/strict";
import { test } from "node:test";

import { pickCompany, readFacts, type Entity } from "./wikidata.ts";

const text = (value: string) => ({ value });
const claim = (value: unknown, extra = {}) => ({ rank: "normal", mainsnak: { datavalue: { value } }, ...extra });
const year = (value: number) => ({ time: `+${value}-00-00T00:00:00Z` });
const at = (value: number) => ({ qualifiers: { P585: [{ datavalue: { value: year(value) } }] } });

const company: Entity = {
  id: "Q1",
  labels: { en: text("Faro Pagos") },
  descriptions: { es: text("empresa española de pagos") },
  claims: {
    P856: [claim("http://www.faropagos.example/")],
    P1128: [claim({ amount: "+120" }, at(2021)), claim({ amount: "+340" }, at(2025)), claim({ amount: "+9" }, { rank: "deprecated", ...at(2026) })],
    P571: [claim(year(2014))],
    P159: [claim({ id: "Q2807" })],
  },
  sitelinks: { enwiki: { title: "Faro Pagos" } },
};
const magazine: Entity = { id: "Q2", labels: { es: text("Faro Pagos") }, claims: { P856: [claim("https://revista.example")] } };

test("lee el último número de empleados y los datos básicos", () => {
  assert.deepEqual(readFacts(company), {
    id: "Q1",
    summary: "empresa española de pagos",
    employees: { count: 340, year: 2025 },
    founded: 2014,
    website: "https://www.faropagos.example/",
    headquartersId: "Q2807",
    industryId: null,
    wikipedia: { language: "en", title: "Faro Pagos" },
  });
});

test("elige por nombre y web, con o sin forma jurídica", () => {
  assert.equal(pickCompany([magazine, company], "Faro Pagos, S.L.")?.id, "Q1");
});

test("ante dos posibles, o ninguna clara, no elige", () => {
  assert.equal(pickCompany([company, { ...company, id: "Q3" }], "Faro Pagos"), null);
  assert.equal(pickCompany([magazine], "Faro Pagos"), null);
  assert.equal(pickCompany([company], "Faro"), null);
});

test("acepta una marca cuya web no lleva el nombre si es la única con plantilla", () => {
  const other = { ...company, claims: { ...company.claims, P856: [claim("https://otra.example")] } };
  assert.equal(pickCompany([other, magazine], "Faro Pagos")?.id, "Q1");
});

test("una entidad vacía no rompe la lectura", () => {
  assert.equal(readFacts({ id: "Q9" }).employees, null);
});
