import assert from "node:assert/strict";
import { test } from "node:test";

import { createSessionPool } from "./session-pool.ts";

test("the session pool handles idle connection errors without logging connection details", (t) => {
  const pool = createSessionPool("postgresql://test@localhost/test");
  t.after(() => pool.end());
  const log = t.mock.method(console, "error", () => {});

  assert.doesNotThrow(() => pool.emit("error", new Error("private connection details")));
  assert.deepEqual(log.mock.calls.map((call) => call.arguments), [["auth_session_pool_idle_error"]]);
});
