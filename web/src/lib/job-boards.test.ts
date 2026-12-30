import assert from "node:assert/strict";
import { test } from "node:test";

import { jobBoardOf } from "./job-boards.ts";

test("cita la bolsa solo en las ofertas que llegan de una", () => {
  assert.equal(jobBoardOf("himalayas")?.url, "https://himalayas.app");
  assert.equal(jobBoardOf("greenhouse"), null);
  assert.equal(jobBoardOf("toString"), null);
});
