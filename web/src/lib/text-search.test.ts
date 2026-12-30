import assert from "node:assert/strict";
import { test } from "node:test";

import { searchPatterns } from "./text-search.ts";

test("busca cada palabra por separado, sin acentos ni palabras vacías", () => {
  assert.deepEqual(searchPatterns("  Backend en Málaga "), ["backend", "malaga"]);
  assert.deepEqual(searchPatterns("de"), ["\\mde"]);
  assert.deepEqual(searchPatterns("   "), []);
});

test("entiende el puesto en español", () => {
  assert.deepEqual(searchPatterns("Ingeniero de datos"), ["(ingeniero|engineer)", "(datos|data)"]);
  assert.deepEqual(searchPatterns("IA"), ["(\\mia|\\mai)"]);
});

test("lo escrito no se interpreta como expresión regular", () => {
  assert.deepEqual(searchPatterns("c++ .net (a|b)*"), ["\\mc\\+\\+", "\\.net", "\\(a", "\\mb\\)\\*"]);
});
