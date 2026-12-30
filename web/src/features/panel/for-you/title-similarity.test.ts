import assert from "node:assert/strict";
import { test } from "node:test";

import type { EmbeddingModel } from "../../ats/review/semantic/embedding-model.ts";
import { titleSimilarity } from "./title-similarity.ts";

/** Vectores de dos dimensiones: datos y ventas. */
const vector = (text: string) => (/data|datos/i.test(text) ? [1, 0] : [0, 1]);

function fakeModel() {
  const embedded: string[] = [];
  const embed = async (texts: string[]) => {
    embedded.push(...texts);
    return { vectors: Float32Array.from(texts.flatMap(vector)), dimensions: 2 };
  };
  return { embedded, model: { id: "prueba", embedQueries: embed, embedPassages: embed } as EmbeddingModel };
}

test("compara cada título una sola vez mientras no cambien los puestos", async () => {
  const { model, embedded } = fakeModel();
  const signal = new AbortController().signal;

  const first = await titleSimilarity(model, ["Ingeniera de datos", "Sales", "Sales"], ["Data Engineer"], signal);
  assert.equal(first.get("Ingeniera de datos"), 1);
  assert.equal(first.get("Sales"), 0);
  assert.deepEqual(embedded, ["Data Engineer", "Ingeniera de datos", "Sales"]);

  await titleSimilarity(model, ["Sales", "Datos II"], ["Data Engineer"], signal);
  assert.deepEqual(embedded.slice(3), ["Data Engineer", "Datos II"]);

  await titleSimilarity(model, ["Sales"], ["Data Engineer"], signal);
  assert.equal(embedded.length, 5);

  const other = await titleSimilarity(model, ["Sales"], ["Account Executive"], signal);
  assert.equal(other.get("Sales"), 1);
});

test("se detiene al cancelar", async () => {
  const { model } = fakeModel();
  await assert.rejects(
    titleSimilarity(model, ["Chef"], ["Cocinero"], AbortSignal.abort(new Error("parado"))),
    /parado/,
  );
});
