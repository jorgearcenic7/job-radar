import assert from "node:assert/strict";
import { test } from "node:test";

import {
  candidateKey,
  closest,
  isExcluded,
  matchesTargets,
  offerIdentity,
  orderByFit,
  splitByTargets,
  type Candidate,
  type Fit,
} from "./ranking.ts";

const candidate = (title: string, changes: Partial<Candidate> = {}): Candidate => ({
  source: "prueba",
  job: title,
  company: "Ejemplo",
  title,
  locations: [],
  zones: ["madrid"],
  family: null,
  minYears: null,
  salary: null,
  isNew: false,
  ...changes,
});
const fit = (percentage: number | null, representative = true): Fit => ({
  percentage,
  representative,
  supported: [],
  missing: [],
  gaps: [],
});

test("compara puestos por palabras completas, sin acentos ni orden", () => {
  const targets = { titles: ["Diseñador UX", "Data Engineer"], families: [] };
  assert.ok(matchesTargets(candidate("UX disenador (Madrid)"), targets));
  assert.ok(matchesTargets(candidate("Data Platform Engineer"), targets));
  assert.ok(!matchesTargets(candidate("Database Engineer"), targets));
});

test("un puesto vacío no coincide con todo", () => {
  assert.ok(!matchesTargets(candidate("Chef"), { titles: [" - "], families: [] }));
});

test("la familia basta aunque el título sea distinto", () => {
  const targets = { titles: [], families: ["ai_ml"] };
  assert.ok(matchesTargets(candidate("LLM Engineer", { family: "ai_ml" }), targets));
});

test("separar no pierde ninguna oferta", () => {
  const all = [candidate("Data Engineer"), candidate("Recruiter")];
  const { matched, others } = splitByTargets(all, { titles: ["data engineer"], families: [] });
  assert.deepEqual([...matched, ...others], all);
  assert.equal(matched.length, 1);
});

test("la IA ordena por similitud y omite lo que no ha comparado", () => {
  const near = candidate("Ingeniera de datos");
  const far = candidate("Comercial");
  const similarity = new Map([[far.title, 0.8], [near.title, 0.93]]);
  assert.deepEqual(closest([far, candidate("Sin comparar"), near], similarity, 5), [near, far]);
  assert.deepEqual(closest([far, near], similarity, 1), [near]);
});

test("un porcentaje fiable va antes que uno alto con pocos datos", () => {
  const [reliable, limited, pending] = ["a", "b", "c"].map((title) => candidate(title));
  const fits = new Map([
    [candidateKey(reliable), fit(60)],
    [candidateKey(limited), fit(100, false)],
  ]);
  assert.deepEqual(orderByFit([pending, limited, reliable], fits), [reliable, limited, pending]);
});

test("a igualdad, primero las nuevas", () => {
  const old = candidate("a");
  const recent = candidate("b", { isNew: true });
  assert.deepEqual(orderByFit([old, recent], new Map()), [recent, old]);
});

test("la misma vacante en otra ciudad se reconoce por empresa y puesto", () => {
  const madrid = { company: "Faro Labs", title: "Data Engineer" };
  assert.equal(offerIdentity(madrid), offerIdentity({ company: "faro labs ", title: "DATA ENGINEER" }));
  assert.notEqual(offerIdentity(madrid), offerIdentity({ ...madrid, title: "AI Engineer" }));
});

test("descarta por empresa o título, con palabras completas", () => {
  const offer = { company: "Consultora Ficticia", title: "Data Analyst, Power BI" };
  assert.ok(isExcluded(offer, ["consultora ficticia"]));
  assert.ok(isExcluded(offer, ["Power BI"]));
  assert.ok(!isExcluded(offer, ["Power Automate", "Ficticia Consultora"]));
  assert.ok(!isExcluded({ company: "Mobi", title: "Mobile Engineer" }, ["BI", "Mob", " "]));
});
