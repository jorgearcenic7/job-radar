import assert from "node:assert/strict";
import { test } from "node:test";

import { chooseAlerts, parseAlerts, type AlertOffer } from "./alert-offer.ts";

const incoming = (id: string, text: string) => ({ id, date: "2026-12-28T09:43:41Z", text });

test("lee puesto, empresa y ubicación sin el saludo ni las notas", () => {
  const offers = parseAlerts({
    offers: [
      incoming("101", "Hola, Marta:\r\nFaro está contratando. Te lo enviamos a partir de tu alerta de «Datos».\r\nData Engineer\r\nFaro\r\nEspaña\r\nSolicitar con perfil y CV\r\nVer anuncio de empleo: "),
      incoming("102", "Tu alerta de empleo para Datos en Madrid\nAnalytics Engineer\nNube Clara\nMadrid\n\n1 contacto\nVer anuncio de empleo: "),
      incoming("103", "\n\nAI Engineer (Madrid, Spain)\nLince\nUnión Europea\n\nEsta empresa busca personal activamente\nVer anuncio de empleo: "),
    ],
  });
  assert.deepEqual(offers?.map(({ id, title, company, location }) => [id, title, company, location]), [
    ["101", "Data Engineer", "Faro", "España"],
    ["102", "Analytics Engineer", "Nube Clara", "Madrid"],
    ["103", "AI Engineer (Madrid, Spain)", "Lince", "Unión Europea"],
  ]);
});

test("ignora un bloque incompleto y rechaza un envío con otra forma", () => {
  assert.deepEqual(parseAlerts({ offers: [incoming("1", "Data Engineer\nFaro")] }), []);
  for (const payload of [null, {}, { offers: [{}] }, { offers: [incoming("1/../x", "a\nb\nc")] }]) {
    assert.equal(parseAlerts(payload), null);
  }
});

const offer = (id: string, title: string, changes: Partial<AlertOffer> = {}): AlertOffer => ({
  id, title, company: `Empresa ${id}`, location: "Madrid", receivedAt: `2026-12-${id}T09:00:00.000Z`, ...changes,
});

test("prioriza los puestos buscados y quita lo que sobra", () => {
  const chosen = chooseAlerts(
    [
      offer("20", "Data Engineer"),
      offer("21", "Consultor de datos"),
      offer("22", "Senior Data Engineer"),
      offer("23", "Data Engineer", { company: "En el radar" }),
      offer("24", "Data Engineer", { location: "Barcelona" }),
      offer("25", "Junior Data Engineer"),
      offer("26", "junior data engineer", { company: "empresa 25" }),
    ],
    {
      seen: [{ company: "En el Radar", title: "Data engineer" }],
      excludedTerms: ["Barcelona"],
      targets: { titles: ["Data Engineer"], families: [] },
    },
  );
  assert.deepEqual(chosen.map(({ id }) => id), ["25", "20", "21"]);
});
