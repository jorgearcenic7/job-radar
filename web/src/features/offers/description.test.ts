import assert from "node:assert/strict";
import { test } from "node:test";

import { describeBlocks } from "./description.ts";

test("separa títulos, párrafos y listas", () => {
  assert.deepEqual(
    describeBlocks("Sobre el equipo\n\nHacemos pagos.\nQué pedimos:\n- Python\n• SQL\nGracias."),
    [
      { kind: "heading", text: "Sobre el equipo" },
      { kind: "paragraph", text: "Hacemos pagos." },
      { kind: "heading", text: "Qué pedimos:" },
      { kind: "list", items: ["Python", "SQL"] },
      { kind: "paragraph", text: "Gracias." },
    ],
  );
});

test("un texto sin saltos queda en un párrafo", () => {
  assert.deepEqual(describeBlocks("Data Engineer. Python y SQL."), [
    { kind: "paragraph", text: "Data Engineer. Python y SQL." },
  ]);
  assert.deepEqual(describeBlocks(" \n "), []);
});

test("la última línea y las líneas cortas seguidas no son títulos", () => {
  assert.deepEqual(
    describeBlocks("Madrid\nHíbrido\nEquipo Faro").map(({ kind }) => kind),
    ["heading", "paragraph", "paragraph"],
  );
});
