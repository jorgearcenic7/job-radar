import assert from "node:assert/strict";
import { test } from "node:test";

import { canSearch, emptyProfile, parseProfile } from "./profile.ts";

function form(entries: [string, string][]): FormData {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
}

function parsed(entries: [string, string][]) {
  const result = parseProfile(form(entries));
  assert.ok(result.ok);
  return result.profile;
}

test("un formulario vacío es un perfil vacío", () => {
  assert.deepEqual(parsed([]), emptyProfile);
});

test("separa los puestos por líneas o comas, sin repetir", () => {
  const { targetTitles } = parsed([
    ["targetTitles", "Data Engineer\nAI Engineer, Data Engineer;\n  "],
  ]);
  assert.deepEqual(targetTitles, ["Data Engineer", "AI Engineer"]);
});

test("lee lo que no interesa igual que los puestos", () => {
  assert.deepEqual(parsed([["excludedTerms", "Power BI\nConsultora Ficticia\nPower BI"]]).excludedTerms, [
    "Power BI",
    "Consultora Ficticia",
  ]);
});

test("descarta zonas y familias que no existen", () => {
  const profile = parsed([
    ["zones", "madrid"],
    ["zones", "barcelona"],
    ["targetFamilies", "ai_ml"],
    ["targetFamilies", "constructor"],
  ]);
  assert.deepEqual(profile.zones, ["madrid"]);
  assert.deepEqual(profile.targetFamilies, ["ai_ml"]);
});

test("completa https y rechaza enlaces peligrosos", () => {
  assert.equal(
    parsed([["githubUrl", "github.com/ejemplo"]]).githubUrl,
    "https://github.com/ejemplo",
  );
  for (const url of ["javascript:alert(1)", "http://ejemplo.com"]) {
    assert.equal(parseProfile(form([["websiteUrl", url]])).ok, false, url);
  }
});

test("rechaza correos y años imposibles", () => {
  assert.equal(parseProfile(form([["email", "sin-arroba"]])).ok, false);
  assert.equal(parseProfile(form([["maxYears", "50"]])).ok, false);
  assert.equal(parseProfile(form([["maxYears", "dos"]])).ok, false);
});

test("para buscar hacen falta zona y puesto", () => {
  assert.equal(canSearch(emptyProfile), false);
  assert.equal(canSearch({ ...emptyProfile, zones: ["madrid"] }), false);
  assert.equal(
    canSearch({ ...emptyProfile, zones: ["madrid"], targetTitles: ["Chef"] }),
    true,
  );
});
