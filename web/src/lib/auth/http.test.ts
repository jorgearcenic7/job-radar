import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import pg from "pg";

import { OAUTH_COOKIE } from "./github.ts";
import { hashSessionToken, insertSession, newSessionToken, SESSION_COOKIE } from "./session-store.ts";

const origin = process.env.TEST_AUTH_ORIGIN;
const allowedUserId = "900000";

describe("private web over HTTP", { skip: !origin && "TEST_AUTH_ORIGIN no definido" }, () => {
  let pool: pg.Pool;
  const hashes: string[] = [];

  before(() => {
    assert.ok(origin);
    const databaseUrl = process.env.TEST_DATABASE_URL;
    assert.ok(databaseUrl, "TEST_DATABASE_URL must point to a disposable database");
    for (const url of [origin, databaseUrl]) {
      assert.match(new URL(url).hostname, /^(localhost|127\.0\.0\.1|\[::1\])$/);
    }
    pool = new pg.Pool({ connectionString: databaseUrl });
  });

  after(async () => {
    if (!pool) return;
    try {
      await pool.query("DELETE FROM public.web_sessions WHERE token_hash = ANY($1)", [hashes]);
    } finally {
      await pool.end();
    }
  });

  async function createSession(userId = allowedUserId, expired = false) {
    const token = newSessionToken();
    const hash = hashSessionToken(token);
    hashes.push(hash);
    if (expired) {
      await pool.query(
        `INSERT INTO public.web_sessions (token_hash, github_user_id, created_at, expires_at)
         VALUES ($1, $2, now() - interval '2 days', now() - interval '1 day')`,
        [hash, userId],
      );
    } else {
      await insertSession(pool, token, userId);
    }
    return token;
  }

  function request(path: string, token?: string, init?: RequestInit) {
    const headers = new Headers(init?.headers);
    if (token) headers.set("Cookie", `${SESSION_COOKIE}=${token}`);
    return fetch(new URL(path, origin), { ...init, headers, redirect: "manual" });
  }

  test("redirects direct page requests to login, without private contents", async () => {
    for (const path of ["/", "/ats?source=ashby&job=1"]) {
      const response = await request(path);
      assert.equal(response.status, 307);
      const target = new URL(response.headers.get("location")!, origin);
      assert.equal(target.pathname, "/login");
      assert.equal(target.searchParams.get("next"), path === "/" ? null : path);
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    }
    const login = await request("/login");
    assert.equal(login.status, 200);
    assert.match(await login.text(), /Acceso privado/);
  });

  test("returns 401 for missing, fabricated, expired and other-account sessions on API and model requests", async () => {
    const otherAccount = await createSession("900009");
    const expired = await createSession(allowedUserId, true);
    const headers = { "Next-Router-Prefetch": "1", Purpose: "prefetch" };
    for (const token of [undefined, newSessionToken(), otherAccount, expired]) {
      for (const path of ["/api", "/api/unknown", "/semantic/manifest.json"]) {
        const response = await request(path, token, { headers });
        assert.equal(response.status, 401, path);
        assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      }
      if (token) {
        for (const path of ["/", "/ats"]) {
          const response = await request(path, token);
          assert.equal(response.status, 307, path);
          assert.match(response.headers.get("location") ?? "", /\/login$/);
        }
      }
    }
  });

  test("starts OAuth with a secure pending cookie and rejects a callback without state", async () => {
    const start = await request("/auth/github?next=%2Fats");
    assert.equal(start.status, 307);
    assert.match(start.headers.get("location") ?? "", /^https:\/\/github\.com\//);
    assert.match(start.headers.get("cache-control") ?? "", /no-store/);
    assert.match(start.headers.get("referrer-policy") ?? "", /^no-referrer$/);
    const cookie = start.headers.get("set-cookie") ?? "";
    assert.match(cookie, new RegExp(`^${OAUTH_COOKIE}=`));
    for (const attribute of [/;\s*Secure/i, /;\s*HttpOnly/i, /;\s*SameSite=Lax/i, /;\s*Path=\//i]) {
      assert.match(cookie, attribute);
    }
    const callback = await request("/auth/github/callback?code=unused", undefined, {
      headers: { Cookie: cookie.split(";")[0] },
    });
    assert.equal(callback.status, 303);
    assert.match(callback.headers.get("location") ?? "", /\/login\?error=state$/);
    assert.match(callback.headers.get("set-cookie") ?? "", /Max-Age=0/i);
    assert.doesNotMatch(callback.headers.get("set-cookie") ?? "", new RegExp(SESSION_COOKIE));
  });

  test("equivalent model URLs preserve session protection, CSP and cache policy", async () => {
    const token = await createSession();
    const manifestPath = "/semantic/manifest.json";
    const manifest = await request(manifestPath, token);
    assert.equal(manifest.status, 200);
    const { version, tokenizer } = await manifest.json() as {
      version: string;
      tokenizer: { path: string };
    };
    const assetPath = ["/semantic", version, tokenizer.path].join("/");
    const paths = [
      [manifestPath, "private, no-cache"],
      [assetPath, "private, max-age=31536000, immutable"],
    ];

    for (const [path, cacheControl] of paths) {
      const start = path.split("/")[1];
      const encodedStart = [...start].map((character) => "%" + character.charCodeAt(0).toString(16)).join("");
      const equivalentPath = "/" + encodedStart + path.slice(start.length + 1);
      for (const url of [path, equivalentPath]) {
        const method = { method: "HEAD" };
        const anonymous = await request(url, undefined, method);
        assert.equal(anonymous.status, 401);
        assert.equal(anonymous.headers.get("cache-control"), "no-store");
        const owner = await request(url, token, method);
        assert.equal(owner.status, 200);
        assert.equal(owner.headers.get("cache-control"), cacheControl);
        assert.equal(owner.headers.get("cross-origin-resource-policy"), "same-origin");
        assert.match(owner.headers.get("content-security-policy") ?? "", /'wasm-unsafe-eval'/);
      }
    }
  });

  test("accepts an owner session, then revokes it through same-origin POST logout", async () => {
    const token = await createSession();
    assert.equal((await request("/", token)).status, 200);
    assert.equal((await request("/ats", token)).status, 200);
    assert.equal((await request("/api/unknown", token)).status, 404);
    const manifest = await request("/semantic/manifest.json", token);
    assert.equal(manifest.status, 200);
    assert.match(manifest.headers.get("cache-control") ?? "", /private/);

    assert.equal((await request("/auth/logout", token)).status, 405);
    for (const headers of [new Headers(), new Headers({ Origin: "https://other.example" })]) {
      const invalid = await request("/auth/logout", token, { method: "POST", headers });
      assert.equal(invalid.status, 403);
    }
    assert.equal((await request("/ats", token)).status, 200);

    const logout = await request("/auth/logout", token, { method: "POST", headers: { Origin: origin! } });
    assert.equal(logout.status, 303);
    assert.match(logout.headers.get("location") ?? "", /\/login\?logged_out=1$/);
    const cleared = logout.headers.get("set-cookie") ?? "";
    assert.match(cleared, new RegExp(`^${SESSION_COOKIE}=;`));
    assert.match(cleared, /Max-Age=0/i);
    assert.match(cleared, /;\s*Secure/i);
    assert.equal((await request("/ats", token)).status, 307);
    assert.equal((await request("/api/unknown", token)).status, 401);
    assert.equal((await request("/semantic/manifest.json", token)).status, 401);
  });
});
