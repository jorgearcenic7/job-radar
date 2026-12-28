import assert from "node:assert/strict";
import { test } from "node:test";

import { returnPath } from "./return-path.ts";

test("vuelve a la oferta que se quería abrir", () => {
  assert.equal(returnPath("/panel/oferta?source=a&job=1"), "/panel/oferta?source=a&job=1");
});

test("no lleva a otra web ni fuera del panel", () => {
  for (const value of [
    "https://malo.example/panel", "//malo.example/panel", "/\\malo.example/panel",
    "javascript:alert(1)", "/panel/../ats", "/panelfalso", "", undefined, ["/panel/perfil"],
  ]) {
    assert.equal(returnPath(value), "/panel", String(value));
  }
});
