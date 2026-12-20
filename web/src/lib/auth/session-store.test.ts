import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, describe, test } from "node:test";

import pg from "pg";

import {
  SESSION_TTL_SECONDS,
  deleteSession,
  findSessionUser,
  hashSessionToken,
  insertSession,
  isWellFormedSessionToken,
  newSessionToken,
  type Queryable,
} from "./session-store.ts";

type Call = { text: string; values: unknown[] };

function fakeDb(rows: unknown[] = []): Queryable & { calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    async query<Row>(text: string, values: unknown[]) {
      calls.push({ text, values });
      return { rows: rows as Row[], rowCount: rows.length };
    },
  };
}

describe("session tokens", () => {
  test("are 256-bit, URL-safe and unique", () => {
    const tokens = new Set(Array.from({ length: 50 }, newSessionToken));
    assert.equal(tokens.size, 50);
    for (const token of tokens) {
      assert.ok(isWellFormedSessionToken(token));
      assert.equal(Buffer.from(token, "base64url").length, 32);
    }
  });

  test("reject anything that is not a generated token", () => {
    for (const value of [undefined, null, 42, "", "a".repeat(42), "a".repeat(44), `${"a".repeat(42)}=`, `${"a".repeat(42)}/`]) {
      assert.equal(isWellFormedSessionToken(value), false, String(value));
    }
  });

  test("are stored only as their SHA-256", () => {
    const token = newSessionToken();
    assert.equal(hashSessionToken(token), createHash("sha256").update(token).digest("hex"));
    assert.notEqual(hashSessionToken(token), token);
  });
});

describe("session store queries", () => {
  test("insert purges expired sessions and never sends the raw token", async () => {
    const db = fakeDb([{ expires_at: new Date("2027-01-01T00:00:00Z") }]);
    const token = newSessionToken();
    const expires = await insertSession(db, token, "12345");
    assert.deepEqual(expires, new Date("2027-01-01T00:00:00Z"));
    assert.match(db.calls[0].text, /DELETE FROM public\.web_sessions WHERE expires_at <= CURRENT_TIMESTAMP/);
    assert.deepEqual(db.calls[1].values, [hashSessionToken(token), "12345", SESSION_TTL_SECONDS]);
    assert.ok(!JSON.stringify(db.calls).includes(token));
  });

  test("insert refuses malformed tokens without touching the database", async () => {
    const db = fakeDb();
    await assert.rejects(insertSession(db, "forged", "1"), /invalid-session-token/);
    assert.equal(db.calls.length, 0);
  });

  test("lookup and delete skip the database for forged cookies", async () => {
    const db = fakeDb();
    assert.equal(await findSessionUser(db, "forged"), null);
    assert.equal(await findSessionUser(db, undefined), null);
    await deleteSession(db, "forged");
    assert.equal(db.calls.length, 0);
  });

  test("lookup only accepts unexpired sessions by hash", async () => {
    const db = fakeDb([{ github_user_id: "12345" }]);
    const token = newSessionToken();
    assert.equal(await findSessionUser(db, token), "12345");
    assert.match(db.calls[0].text, /expires_at > CURRENT_TIMESTAMP/);
    assert.deepEqual(db.calls[0].values, [hashSessionToken(token)]);
  });
});

// Contra PostgreSQL real con las migraciones aplicadas (scripts/migrate.py).
const databaseUrl = process.env.TEST_DATABASE_URL;

describe("session store on PostgreSQL", { skip: databaseUrl ? false : "TEST_DATABASE_URL no definida" }, () => {
  let pool: pg.Pool;
  const hashes: string[] = [];

  function trackedToken() {
    const token = newSessionToken();
    hashes.push(hashSessionToken(token));
    return token;
  }

  before(() => {
    pool = new pg.Pool({ connectionString: databaseUrl, max: 2 });
  });

  after(async () => {
    try {
      await pool.query("DELETE FROM web_sessions WHERE token_hash = ANY($1)", [hashes]);
    } finally {
      await pool.end();
    }
  });

  test("creates, finds and revokes a session", async () => {
    const token = trackedToken();
    const expires = await insertSession(pool, token, "900001");
    const ttl = (expires.getTime() - Date.now()) / 1000;
    assert.ok(Math.abs(ttl - SESSION_TTL_SECONDS) < 120, `ttl=${ttl}`);
    assert.equal(await findSessionUser(pool, token), "900001");
    assert.equal(await findSessionUser(pool, newSessionToken()), null);

    const { rows } = await pool.query("SELECT token_hash FROM web_sessions WHERE token_hash = $1", [hashSessionToken(token)]);
    assert.deepEqual(rows.map((row) => row.token_hash), [hashSessionToken(token)]);

    await deleteSession(pool, token);
    assert.equal(await findSessionUser(pool, token), null);
  });

  test("ignores and purges expired sessions", async () => {
    const expired = trackedToken();
    await pool.query(
      `INSERT INTO web_sessions (token_hash, github_user_id, created_at, expires_at)
       VALUES ($1, 900002, now() - interval '9 days', now() - interval '2 days')`,
      [hashSessionToken(expired)],
    );
    assert.equal(await findSessionUser(pool, expired), null);
    await insertSession(pool, trackedToken(), "900002");
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM web_sessions WHERE token_hash = $1", [hashSessionToken(expired)]);
    assert.equal(rows[0].n, 0);
  });

  test("the schema rejects raw tokens and non-positive users", async () => {
    await assert.rejects(
      pool.query("INSERT INTO web_sessions (token_hash, github_user_id, expires_at) VALUES ($1, 1, now() + interval '1 day')", [newSessionToken()]),
      /check constraint/,
    );
    await assert.rejects(
      pool.query("INSERT INTO web_sessions (token_hash, github_user_id, expires_at) VALUES ($1, 0, now() + interval '1 day')", ["a".repeat(64)]),
      /check constraint/,
    );
  });
});
