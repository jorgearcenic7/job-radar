import assert from "node:assert/strict";
import { test } from "node:test";

import type { Status } from "../applications/application.ts";
import type { MailReading } from "./classify.ts";
import { linkMail, type Tracked } from "./link.ts";

const tracked = (id: string, company: string, title: string, status: Status = "applied"): Tracked => ({
  id,
  company,
  title,
  status,
});
const mail = { subject: "Tu candidatura", fromName: "Faro Labs Hiring Team", body: "" };
const reading = (status: MailReading["status"], title = "", company = "Faro Labs"): MailReading => ({
  status,
  company,
  title,
});

test("asocia el correo por empresa y puesto", () => {
  const applications = [
    tracked("datos", "Faro Labs", "Data Engineer"),
    tracked("ia", "Faro Labs", "AI Engineer (Madrid)"),
    tracked("otra", "Orbital", "Data Engineer"),
  ];
  assert.deepEqual(linkMail(mail, reading("rejected", "Data Engineer"), applications), {
    kind: "matched",
    id: "datos",
    status: "rejected",
  });
});

test("un rechazo sin puesto y con dos procesos vivos queda para revisar", () => {
  const applications = [
    tracked("a", "Faro Labs", "Data Engineer"),
    tracked("b", "Faro Labs", "AI Engineer"),
  ];
  assert.deepEqual(linkMail(mail, reading("rejected"), applications), { kind: "review" });
});

test("si solo uno sigue vivo, es ese", () => {
  const applications = [
    tracked("a", "Faro Labs", "Data Engineer", "rejected"),
    tracked("b", "Faro Labs", "AI Engineer"),
  ];
  assert.deepEqual(linkMail(mail, reading("interview"), applications), {
    kind: "matched",
    id: "b",
    status: "interview",
  });
});

test("un rechazo de un puesto que no consta no se atribuye a otro", () => {
  const applications = [tracked("a", "Faro Labs", "Data Engineer")];
  assert.deepEqual(linkMail(mail, reading("rejected", "Product Designer"), applications), {
    kind: "review",
  });
});

test("un acuse desconocido crea la candidatura; un rechazo, no", () => {
  assert.deepEqual(linkMail(mail, reading("applied", "Data Engineer"), []), { kind: "new" });
  assert.deepEqual(linkMail(mail, reading("rejected", "Data Engineer"), []), { kind: "review" });
  assert.deepEqual(linkMail({ ...mail, fromName: "" }, reading("applied", "", ""), []), {
    kind: "review",
  });
});

test("no retrocede ni reabre un proceso", () => {
  const cases: [Status, MailReading["status"], Status | null][] = [
    ["saved", "applied", "applied"],
    ["interview", "applied", null],
    ["offer", "interview", null],
    ["interview", "rejected", "rejected"],
    ["rejected", "applied", null],
    ["accepted", "rejected", null],
  ];
  for (const [current, incoming, expected] of cases) {
    const link = linkMail(mail, reading(incoming), [tracked("a", "Faro Labs", "Data Engineer", current)]);
    assert.deepEqual(link, { kind: "matched", id: "a", status: expected }, `${current} + ${incoming}`);
  }
});

test("la empresa se busca por palabras completas", () => {
  const applications = [tracked("a", "Far", "Data Engineer")];
  assert.deepEqual(linkMail(mail, reading("rejected"), applications), { kind: "review" });
});

test("una novedad sin clasificar siempre se revisa", () => {
  const applications = [tracked("a", "Faro Labs", "Data Engineer")];
  assert.deepEqual(linkMail(mail, reading("unclear", "Data Engineer"), applications), { kind: "review" });
});

test("quien no contestaba puede hacerlo más tarde", () => {
  const applications = [tracked("a", "Faro Labs", "Data Engineer", "silent")];
  const status = (incoming: MailReading["status"]) => {
    const link = linkMail(mail, reading(incoming, "Data Engineer"), applications);
    return link.kind === "matched" ? link.status : link.kind;
  };
  assert.equal(status("interview"), "interview");
  assert.equal(status("rejected"), "rejected");
  assert.equal(status("applied"), null);
});
