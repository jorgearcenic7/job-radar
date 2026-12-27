import assert from "node:assert/strict";
import { test } from "node:test";

import type { LocalChatModel } from "../../ats/review/generative/chat-model.ts";
import { draftAnswer } from "./draft-answer.ts";

const input = {
  question: "¿Por qué te interesa?",
  cvText: "x".repeat(20_000),
  offer: { company: "Acme", title: "Data Engineer", description: "y".repeat(20_000) },
};
const signal = new AbortController().signal;

function modelReturning(output: unknown) {
  const calls: Parameters<LocalChatModel["complete"]>[0][] = [];
  const model: LocalChatModel = {
    id: "prueba",
    async complete(request) {
      calls.push(request);
      return output;
    },
  };
  return { model, calls };
}

test("recorta la entrada para que quepa en el contexto", async () => {
  const { model, calls } = modelReturning({ answer: " Porque sí. " });

  assert.equal(await draftAnswer(model, input, signal), "Porque sí.");
  assert.ok(calls[0].data.length < 10_500);
  assert.equal(calls[0].limits?.context, 4096);
});

test("una respuesta vacía o mal formada no es un borrador", async () => {
  for (const output of [{ answer: "" }, { answer: 3 }, {}, null, "texto"]) {
    const { model } = modelReturning(output);
    assert.equal(await draftAnswer(model, input, signal), null);
  }
});
