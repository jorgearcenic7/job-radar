import assert from "node:assert/strict";
import { test } from "node:test";

import { requestedSkills } from "./requested.ts";

test("separa lo necesario de lo deseable y no repite", () => {
  const { needed, preferred } = requestedSkills(
    "Requirements\n- Python and SQL\n- Strong Python\n- English C1\nNice to have\n- Kubernetes\n- SQL",
  );
  assert.deepEqual(needed.slice(0, 2), ["Python", "SQL"]);
  assert.ok(needed.some((label) => /ingl/i.test(label)));
  assert.deepEqual(preferred, ["Kubernetes"]);
});

test("una oferta sin descripción no pide nada", () => {
  assert.deepEqual(requestedSkills(""), { needed: [], preferred: [] });
});
