import assert from "node:assert/strict";
import { test } from "node:test";

import { measureAccuracy, type Rating } from "./accuracy.ts";

const rated = (fit: number | null, yes: number, no: number): Rating[] => [
  ...Array.from({ length: yes }, () => ({ interested: true, fit })),
  ...Array.from({ length: no }, () => ({ interested: false, fit })),
];

test("cuenta las que interesan en total y por porcentaje", () => {
  const { total, bands } = measureAccuracy([
    ...rated(70, 6, 2),
    ...rated(69, 2, 4),
    ...rated(0, 1, 5),
    ...rated(null, 1, 0),
  ]);
  assert.deepEqual([total.rated, total.interested], [21, 10]);
  assert.deepEqual(bands, [
    { label: "70 % o más", rated: 8, interested: 6 },
    { label: "Entre 40 y 69 %", rated: 6, interested: 2 },
    { label: "Menos de 40 %", rated: 6, interested: 1 },
  ]);
});

test("no compara porcentajes con pocas valoraciones", () => {
  assert.deepEqual(measureAccuracy([...rated(100, 9, 1), ...rated(50, 2, 2)]).bands, []);
  assert.deepEqual(measureAccuracy([]).total, { label: "Todas", rated: 0, interested: 0 });
});
