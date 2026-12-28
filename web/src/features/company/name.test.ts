import assert from "node:assert/strict";
import { test } from "node:test";

import { compactName, readCompanyName, shortName } from "./name.ts";

test("quita aclaraciones y formas jurídicas", () => {
  assert.equal(shortName("Faro (incl. Luz)"), "Faro");
  assert.equal(shortName("Faro Pagos, S.L."), "Faro Pagos");
  assert.equal(shortName("Faro Inc."), "Faro");
  assert.equal(shortName("Visaje"), "Visaje");
  assert.equal(compactName("Dátil & Más S.A."), "datilmas");
});

test("rechaza un nombre vacío, repetido o demasiado largo", () => {
  for (const value of [undefined, " ", ["a", "b"], "x".repeat(201)]) {
    assert.equal(readCompanyName(value), null);
  }
});
