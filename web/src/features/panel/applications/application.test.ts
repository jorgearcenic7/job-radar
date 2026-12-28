import assert from "node:assert/strict";
import { test } from "node:test";

import { safeExternalUrl } from "../../../lib/urls.ts";
import { isActive, isStatus, matchesSearch, parseNewApplication } from "./application.ts";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

test("reconoce solo los estados del panel", () => {
  assert.ok(isStatus("interview"));
  for (const value of ["", "toString", "Entrevista", null, 3]) {
    assert.ok(!isStatus(value), String(value));
  }
});

test("una oferta aceptada o rechazada ya no está activa", () => {
  assert.ok(isActive("saved"));
  assert.ok(isActive("offer"));
  assert.ok(!isActive("accepted"));
  assert.ok(!isActive("rejected"));
});

test("una candidatura manual necesita empresa y puesto", () => {
  assert.deepEqual(
    parseNewApplication(form({ company: " Acme ", title: "Chef" }), safeExternalUrl),
    { company: "Acme", title: "Chef", url: "" },
  );
  assert.ok("error" in parseNewApplication(form({ company: "Acme" }), safeExternalUrl));
});

test("no guarda enlaces que no sean https", () => {
  const result = parseNewApplication(
    form({ company: "Acme", title: "Chef", url: "javascript:alert(1)" }),
    safeExternalUrl,
  );
  assert.ok("error" in result);
});

test("busca por empresa, puesto y notas sin exigir acentos", () => {
  const application = { company: "Faro Análisis", title: "Data Engineer", notes: "Hablé con Marta" };
  assert.ok(matchesSearch(application, "analisis data"));
  assert.ok(matchesSearch(application, "MARTA"));
  assert.ok(!matchesSearch(application, "faro frontend"));
});
