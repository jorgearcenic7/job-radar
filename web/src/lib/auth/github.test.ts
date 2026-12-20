import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { AuthConfig } from "./config.ts";
import {
  completeGithubLogin,
  pkceChallenge,
  readOAuthCookie,
  safeReturnTo,
  startGithubLogin,
} from "./github.ts";

const config: AuthConfig = {
  clientId: "Ov23liExampleClient",
  clientSecret: "0123456789abcdef0123456789abcdef01234567",
  allowedUserId: "1234567",
  origin: "https://job-radar.example.com",
  callbackUrl: "https://job-radar.example.com/auth/github/callback",
  sessionDatabaseUrl: "postgresql://sessions@localhost/job_radar",
};

type Recorded = { url: string; init: RequestInit };

function githubStub({
  token = { status: 200, body: { access_token: "gho_example", token_type: "bearer" } as unknown },
  user = { status: 200, body: { id: 1234567, login: "owner" } as unknown },
}: { token?: { status: number; body: unknown }; user?: { status: number; body: unknown } } = {}) {
  const calls: Recorded[] = [];
  const fetcher = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init });
    const reply = url.startsWith("https://github.com/login/oauth/access_token") ? token : user;
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  }) as typeof fetch;
  return { calls, fetcher };
}

function pendingLogin(returnTo: unknown = "/ats?source=a&job=1") {
  const { location, cookie } = startGithubLogin(config, returnTo);
  const url = new URL(location);
  return { url, cookie, state: url.searchParams.get("state")! };
}

describe("return paths", () => {
  test("keep internal paths with their query", () => {
    assert.equal(safeReturnTo("/ats?source=greenhouse&job=12"), "/ats?source=greenhouse&job=12");
    assert.equal(safeReturnTo("/?q=data&page=2"), "/?q=data&page=2");
  });

  test("reject external, protocol-relative and auth paths", () => {
    for (const value of [
      undefined, "", "https://evil.example", "//evil.example", "/\\evil.example",
      "/\nheader", "/\r\nSet-Cookie:x", "/login", "/login?next=/", "/auth/github", "/auth/logout",
      "/.//evil.example", "/api/anything", "/%0d%0aSet-Cookie:x",
      `/${"a".repeat(2048)}`,
    ]) {
      assert.equal(safeReturnTo(value), "/", String(value));
    }
  });

});

describe("authorization request", () => {
  test("uses the fixed GitHub URL, callback, PKCE S256 and no scopes", () => {
    const { url, cookie } = pendingLogin();
    assert.equal(url.origin + url.pathname, "https://github.com/login/oauth/authorize");
    assert.equal(url.searchParams.get("client_id"), config.clientId);
    assert.equal(url.searchParams.get("redirect_uri"), config.callbackUrl);
    assert.equal(url.searchParams.get("scope"), "");
    assert.equal(url.searchParams.get("allow_signup"), "false");
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
    const pending = readOAuthCookie(cookie)!;
    assert.equal(url.searchParams.get("state"), pending.state);
    assert.equal(url.searchParams.get("code_challenge"), pkceChallenge(pending.verifier));
    assert.ok(!url.toString().includes(pending.verifier));
    assert.ok(!url.toString().includes(config.clientSecret));
    assert.equal(pending.returnTo, "/ats?source=a&job=1");
  });

  test("PKCE matches the RFC 7636 example", () => {
    assert.equal(
      pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });

  test("each login gets a fresh state and verifier", () => {
    assert.notEqual(pendingLogin().state, pendingLogin().state);
  });

  test("corrupt or tampered cookies are ignored", () => {
    for (const value of [undefined, "", "not-base64!", Buffer.from("{}").toString("base64url"),
      Buffer.from(JSON.stringify({ state: "x", verifier: "y", returnTo: "/" })).toString("base64url")]) {
      assert.equal(readOAuthCookie(value), null);
    }
    const forged = Buffer.from(JSON.stringify({ state: "a".repeat(43), verifier: "b".repeat(43), returnTo: "https://evil.example" })).toString("base64url");
    assert.equal(readOAuthCookie(forged)?.returnTo, "/");
  });
});

describe("callback", () => {
  test("accepts the allowed account and sends the PKCE verifier and secret only to GitHub", async () => {
    const { cookie, state } = pendingLogin();
    const { calls, fetcher } = githubStub();
    const result = await completeGithubLogin({ config, code: "code123", state, error: null, cookie }, fetcher);
    assert.deepEqual(result, { ok: true, returnTo: "/ats?source=a&job=1" });
    assert.equal(calls.length, 2);
    const body = new URLSearchParams(String(calls[0].init.body));
    assert.equal(body.get("code_verifier"), readOAuthCookie(cookie)!.verifier);
    assert.equal(body.get("client_secret"), config.clientSecret);
    assert.equal(body.get("redirect_uri"), config.callbackUrl);
    assert.equal(calls[1].url, "https://api.github.com/user");
    assert.equal(new Headers(calls[1].init.headers).get("authorization"), "Bearer gho_example");
    assert.equal(calls[0].init.redirect, "error");
  });

  test("rejects any other GitHub account", async () => {
    const { cookie, state } = pendingLogin();
    const { fetcher } = githubStub({ user: { status: 200, body: { id: 7654321 } } });
    assert.deepEqual(
      await completeGithubLogin({ config, code: "c", state, error: null, cookie }, fetcher),
      { ok: false, reason: "forbidden" },
    );
  });

  test("rejects a missing, mismatched or replayed state without calling GitHub", async () => {
    const { cookie, state } = pendingLogin();
    const other = pendingLogin();
    for (const input of [
      { state, cookie: undefined },
      { state: null, cookie },
      { state: other.state, cookie },
      { state, cookie: other.cookie },
    ]) {
      const { calls, fetcher } = githubStub();
      const result = await completeGithubLogin({ config, code: "c", error: null, ...input }, fetcher);
      assert.deepEqual(result, { ok: false, reason: "state" });
      assert.equal(calls.length, 0);
    }
  });

  test("reports a denied authorization", async () => {
    const { cookie, state } = pendingLogin();
    const { calls, fetcher } = githubStub();
    assert.deepEqual(
      await completeGithubLogin({ config, code: null, state, error: "access_denied", cookie }, fetcher),
      { ok: false, reason: "denied" },
    );
    assert.equal(calls.length, 0);
  });

  test("maps GitHub failures to generic reasons", async () => {
    const cases: [Parameters<typeof githubStub>[0], string][] = [
      [{ token: { status: 200, body: { error: "bad_verification_code" } } }, "exchange"],
      [{ token: { status: 500, body: {} } }, "exchange"],
      [{ user: { status: 401, body: {} } }, "profile"],
      [{ user: { status: 200, body: { id: "1234567" } } }, "profile"],
    ];
    for (const [stub, reason] of cases) {
      const { cookie, state } = pendingLogin();
      const result = await completeGithubLogin({ config, code: "c", state, error: null, cookie }, githubStub(stub).fetcher);
      assert.deepEqual(result, { ok: false, reason }, reason);
    }
    const { cookie, state } = pendingLogin();
    const failing = (async () => { throw new TypeError("network"); }) as typeof fetch;
    assert.deepEqual(await completeGithubLogin({ config, code: "c", state, error: null, cookie }, failing), { ok: false, reason: "exchange" });
  });
});
