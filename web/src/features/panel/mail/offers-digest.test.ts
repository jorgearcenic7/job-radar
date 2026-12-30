import assert from "node:assert/strict";
import { test } from "node:test";

import { digestWindow, renderDigest, type DigestOffer } from "./offers-digest.ts";

const PANEL = "https://radar.example/panel";
const offer = (changes: Partial<DigestOffer> = {}): DigestOffer => ({
  company: "Faro Pagos",
  title: "Data Engineer",
  zones: ["madrid"],
  salary: null,
  url: "https://radar.example/panel/oferta?source=a&job=1",
  ...changes,
});

test("el periodo deja asentar la ingesta y no repite lo ya avisado", () => {
  const now = new Date("2026-12-28T10:00:00Z");
  assert.deepEqual(digestWindow("2026-12-27T09:30:00Z", now), {
    since: new Date("2026-12-27T09:30:00Z"),
    until: new Date("2026-12-28T09:30:00Z"),
  });
});

test("una fecha antigua o futura se acota y una inválida se rechaza", () => {
  const now = new Date("2026-12-28T10:00:00Z");
  assert.equal(digestWindow("2020-01-01", now)?.since.toISOString(), "2026-12-14T09:30:00.000Z");
  const future = digestWindow("2027-01-01", now);
  assert.deepEqual(future?.since, future?.until);
  assert.equal(digestWindow(null, now), null);
  assert.equal(digestWindow("ayer", now), null);
});

test("sin ofertas no hay correo", () => {
  assert.equal(renderDigest([], PANEL), null);
});

test("una sola oferta se nombra en el asunto", () => {
  const digest = renderDigest([offer({ salary: "30.000 €" })], PANEL);
  assert.equal(digest?.subject, "Oferta nueva: Data Engineer en Faro Pagos");
  assert.match(digest?.text ?? "", /Faro Pagos, Madrid, 30\.000 €/);
});

test("los textos externos no pueden añadir HTML ni cabeceras", () => {
  const digest = renderDigest([offer({ title: 'Data\r\nBcc: x <img src="x">' })], PANEL);
  assert.doesNotMatch(digest?.subject ?? "", /[\r\n]/);
  assert.doesNotMatch(digest?.html ?? "", /<img/);
});

test("una lista larga se corta y dice cuántas faltan", () => {
  const digest = renderDigest(Array.from({ length: 30 }, () => offer()), PANEL);
  assert.equal(digest?.subject, "30 ofertas nuevas para ti");
  assert.match(digest?.text ?? "", /Y 5 más en tu panel/);
});
