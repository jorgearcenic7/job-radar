import assert from "node:assert/strict";
import { test } from "node:test";

import { calendarEvent } from "./calendar.ts";

const NOW = new Date("2026-12-28T09:05:07.123Z");
const base = { id: "abc", company: "Faro Labs", title: "Data Engineer", nextStep: "Entrevista" };

test("crea un evento de un día completo", () => {
  const lines = calendarEvent(base, "2026-12-31", NOW).split("\r\n");
  for (const line of [
    "UID:abc@job-radar",
    "DTSTAMP:20261228T090507Z",
    "DTSTART;VALUE=DATE:20261231",
    "DTEND;VALUE=DATE:20270101",
    "SUMMARY:Entrevista · Faro Labs",
  ]) {
    assert.ok(lines.includes(line), line);
  }
});

test("un texto no puede añadir líneas ni campos al calendario", () => {
  const event = calendarEvent(
    { ...base, nextStep: "SQL; repaso, con\nEND:VEVENT" },
    "2026-12-31",
    NOW,
  );
  assert.ok(event.includes("SUMMARY:SQL\\; repaso\\, con\\nEND:VEVENT · Faro Labs"));
  assert.equal(event.split("\r\n").filter((line) => line === "END:VEVENT").length, 1);
});

test("parte las líneas largas sin romper caracteres", () => {
  const nextStep = "ñ".repeat(120);
  const event = calendarEvent({ ...base, nextStep }, "2026-12-31", NOW);
  for (const line of event.split("\r\n")) {
    assert.ok(new TextEncoder().encode(line).length <= 75);
  }
  assert.ok(event.replaceAll("\r\n ", "").includes(nextStep));
});
