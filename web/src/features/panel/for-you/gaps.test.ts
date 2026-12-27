import assert from "node:assert/strict";
import { test } from "node:test";

import { commonGaps } from "./gaps.ts";
import { candidateKey, type Candidate, type Fit } from "./ranking.ts";

const candidate = (job: string): Candidate => ({
  source: "prueba",
  job,
  company: "Ejemplo",
  title: "Data Engineer",
  locations: [],
  zones: [],
  family: null,
  minYears: null,
  salary: null,
  isNew: false,
});
const fit = (gaps: string[], percentage: number | null = 50): Fit => ({
  percentage,
  representative: true,
  supported: [],
  missing: [],
  gaps,
});

function run(...fits: (Fit | null)[]) {
  const candidates = fits.map((_, index) => candidate(String(index)));
  const known = new Map<string, Fit>();
  fits.forEach((value, index) => {
    if (value) known.set(candidateKey(candidates[index]), value);
  });
  return commonGaps(candidates, known);
}

test("ordena por número de ofertas y omite lo que solo pide una", () => {
  assert.deepEqual(run(fit(["AWS", "dbt"]), fit(["dbt", "AWS"]), fit(["dbt", "Kafka"])), {
    compared: 3,
    gaps: [
      { label: "dbt", offers: 3 },
      { label: "AWS", offers: 2 },
    ],
  });
});

test("no cuenta las ofertas sin comparar ni las que no dan porcentaje", () => {
  assert.deepEqual(run(fit(["dbt"]), fit(["dbt"], null), null), { compared: 1, gaps: [] });
});
