import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_MESSAGES, parseIncoming } from "./incoming.ts";

const message = {
  id: "18f0a",
  date: "2026-12-01T10:00:00Z",
  fromName: "Faro Labs",
  subject: "Hola",
  body: "Texto",
};

test("ordena los mensajes del más antiguo al más reciente", () => {
  const messages = parseIncoming({
    messages: [message, { ...message, id: "antes", date: "2026-11-01T10:00:00+01:00" }],
  });
  assert.deepEqual(messages?.map(({ id }) => id), ["antes", "18f0a"]);
});

test("recorta el texto y quita caracteres que la base no admite", () => {
  const [parsed] = parseIncoming({
    messages: [{ ...message, subject: "a\0b", body: "x".repeat(10_000) }],
  })!;
  assert.equal(parsed.subject, "ab");
  assert.equal(parsed.body.length, 3_000);
});

test("rechaza envíos con otra forma", () => {
  for (const payload of [
    null,
    {},
    { messages: "x" },
    { messages: [null] },
    { messages: [{ ...message, id: "a b" }] },
    { messages: [{ ...message, date: "ayer" }] },
    { messages: [{ ...message, body: 3 }] },
    { messages: Array(MAX_MESSAGES + 1).fill(message) },
  ]) {
    assert.equal(parseIncoming(payload), null);
  }
});
