import assert from "node:assert/strict";
import { test } from "node:test";

import { describeDate } from "./dates.ts";

test("cuenta días de calendario en España", () => {
  const now = new Date("2026-12-28T00:30:00Z");
  for (const [date, expected] of [
    ["2026-12-27T23:15:00Z", "Hoy"],
    ["2026-12-27T22:50:00Z", "Ayer"],
    ["2026-12-20T12:00:00Z", "Hace 8 días"],
    ["2026-12-01T12:00:00Z", "Desde el 1 dic"],
    ["2026-12-29T12:00:00Z", "Hoy"],
  ]) {
    assert.equal(describeDate(new Date(date), now), expected);
  }
});
