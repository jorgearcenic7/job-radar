import assert from "node:assert/strict";
import { test } from "node:test";

import { addDays, agenda, forgotten, isDay, localDay } from "./agenda.ts";
import type { Application, Status } from "./application.ts";

const TODAY = "2026-12-28";

function application(
  id: string,
  status: Status,
  daysAgo: number,
  extra: Partial<Application> = {},
): Application {
  const occurredAt = `${addDays(TODAY, -daysAgo)}T10:00:00Z`;
  return {
    id,
    company: "Faro Labs",
    title: "Data Engineer",
    offer: null,
    location: "",
    url: "",
    status,
    nextStep: "",
    nextStepOn: null,
    notes: "",
    updatedAt: occurredAt,
    events: [{ status, origin: "manual", evidence: "", occurredAt }],
    ...extra,
  };
}
const texts = (...applications: Application[]) =>
  agenda(applications, TODAY).map(({ text }) => text);

test("avisa de lo que tiene fecha cercana y calla lo lejano", () => {
  assert.deepEqual(
    texts(
      application("a", "interview", 1, { nextStep: "Entrevista técnica", nextStepOn: "2026-12-29" }),
      application("b", "applied", 1, { nextStep: "Escribir", nextStepOn: "2026-12-20" }),
      application("c", "applied", 1, { nextStepOn: "2026-12-28" }),
      application("d", "applied", 60, { nextStep: "Más adelante", nextStepOn: "2027-01-15" }),
    ),
    ["Desde el 20 dic: Escribir", "Hoy: revisar esta candidatura", "Mañana: Entrevista técnica"],
  );
});

test("sin fecha, avisa por el tiempo que lleva parada", () => {
  assert.deepEqual(
    texts(
      application("a", "saved", 6),
      application("b", "saved", 7),
      application("c", "applied", 13),
      application("d", "applied", 20),
      application("e", "interview", 3),
      application("f", "interview", 3, { nextStep: "Esperar respuesta" }),
    ),
    [
      "Sin noticias desde hace 20 días",
      "Guardada hace 7 días y sin presentar",
      "En entrevistas y sin siguiente paso anotado",
    ],
  );
});

test("una oferta guardada que se cierra se avisa desde el primer día", () => {
  const applications = [application("a", "saved", 0), application("b", "applied", 0)];
  assert.deepEqual(
    agenda(applications, TODAY, new Set(["a", "b"])).map(({ id, text }) => [id, text]),
    [["a", "La oferta ya no está publicada"]],
  );
});

test("los procesos terminados no avisan", () => {
  assert.deepEqual(
    texts(
      application("a", "rejected", 90),
      application("b", "accepted", 90, { nextStepOn: TODAY }),
    ),
    [],
  );
});

test("el día se calcula en España y admite solo fechas reales", () => {
  assert.equal(localDay(new Date("2026-12-27T23:30:00Z")), "2026-12-28");
  assert.equal(addDays("2026-12-28", 7), "2027-01-04");
  assert.ok(isDay("2028-02-29"));
  for (const value of ["2026-02-31", "2026-13-01", "28/12/2026", "", null]) {
    assert.ok(!isDay(value), String(value));
  }
});

test("tras mucho silencio deja de insistir y ofrece cerrarlas juntas", () => {
  const applications = [
    application("a", "applied", 45),
    application("b", "applied", 44),
    application("c", "applied", 90, { nextStepOn: "2027-01-15" }),
    application("d", "interview", 90),
  ];
  assert.deepEqual(forgotten(applications, TODAY).map(({ id }) => id), ["a"]);
  assert.deepEqual(agenda(applications, TODAY).map(({ id }) => id), ["d", "b"]);
});
