import assert from "node:assert/strict";
import { test } from "node:test";

import { addDays } from "./agenda.ts";
import type { Application, Status } from "./application.ts";
import { describeOutcomes, outcomes } from "./outcomes.ts";

/** Historial como [estado, día], del más antiguo al más reciente. */
function application(...history: [Status, number][]): Application {
  const events = history
    .map(([status, day]) => ({
      status,
      origin: "manual" as const,
      evidence: "",
      occurredAt: `${addDays("2026-11-01", day)}T10:00:00Z`,
    }))
    .reverse();
  return {
    id: "a",
    company: "Faro Labs",
    title: "Data Engineer",
    offer: null,
    location: "",
    url: "",
    status: events[0].status,
    nextStep: "",
    nextStepOn: null,
    notes: "",
    updatedAt: events[0].occurredAt,
    events,
  };
}

test("resume respuestas, entrevistas y espera habitual", () => {
  const result = outcomes([
    application(["applied", 0]),
    application(["applied", 0], ["rejected", 20]),
    application(["applied", 0], ["interview", 6], ["rejected", 15]),
    application(["applied", 0], ["interview", 8]),
    application(["saved", 0]),
    application(["saved", 0], ["discarded", 1]),
  ]);
  assert.deepEqual(result, { applied: 4, answered: 3, interviewed: 2, days: 8 });
  assert.equal(
    describeOutcomes(result!),
    "Has presentado 4 y te han respondido a 3, normalmente en 8 días. 2 han llegado a entrevista.",
  );
});

test("un rechazo sin fecha de envío cuenta, pero no inventa la espera", () => {
  const rejected = application(["rejected", 3]);
  assert.deepEqual(outcomes([rejected, rejected, rejected]), {
    applied: 3,
    answered: 3,
    interviewed: 0,
    days: null,
  });
});

test("con menos de tres presentadas no resume nada", () => {
  assert.equal(outcomes([application(["applied", 0]), application(["applied", 0])]), null);
});

test("sin respuestas lo dice sin porcentajes", () => {
  assert.equal(
    describeOutcomes({ applied: 3, answered: 0, interviewed: 0, days: null }),
    "Has presentado 3 y todavía no te han respondido.",
  );
});
