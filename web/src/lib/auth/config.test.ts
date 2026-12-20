import assert from "node:assert/strict";
import { test } from "node:test";

import { readAuthConfig } from "./config.ts";

const valid = {
  GITHUB_CLIENT_ID: "Ov23liExampleClient",
  GITHUB_CLIENT_SECRET: "0123456789abcdef0123456789abcdef01234567",
  AUTH_GITHUB_USER_ID: "1234567",
  AUTH_ORIGIN: "https://job-radar.example.com",
  AUTH_SESSION_DATABASE_URL: "postgresql://sessions@localhost/job_radar",
};

test("a complete configuration derives the fixed callback URL", () => {
  assert.deepEqual(readAuthConfig(valid), {
    clientId: valid.GITHUB_CLIENT_ID,
    clientSecret: valid.GITHUB_CLIENT_SECRET,
    allowedUserId: "1234567",
    origin: "https://job-radar.example.com",
    callbackUrl: "https://job-radar.example.com/auth/github/callback",
    sessionDatabaseUrl: valid.AUTH_SESSION_DATABASE_URL,
  });
});

test("missing variables fail closed even with a jobs or ingestion database URL", () => {
  assert.equal(readAuthConfig({}), null);
  for (const variable of Object.keys(valid)) {
    assert.equal(readAuthConfig({
      ...valid,
      [variable]: undefined,
      WEB_DATABASE_URL: valid.AUTH_SESSION_DATABASE_URL,
      DATABASE_URL: valid.AUTH_SESSION_DATABASE_URL,
    }), null, variable);
  }
  assert.equal(readAuthConfig({ ...valid, AUTH_SESSION_DATABASE_URL: "https://example.test/db" }), null);
});

test("the allowed user must be a GitHub numeric ID, not a login", () => {
  for (const id of ["jorge", "0", "-1", "12 3", "1.5", "9007199254740992"]) {
    assert.equal(readAuthConfig({ ...valid, AUTH_GITHUB_USER_ID: id }), null, id);
  }
});

test("the origin must be HTTPS, or HTTP only on loopback, and carry no path", () => {
  const accepted = ["https://job-radar.example.com", "http://localhost:3000", "http://127.0.0.1:3107"];
  const rejected = [
    "http://job-radar.example.com",
    "https://job-radar.example.com/",
    "https://job-radar.example.com/app",
    "https://user:pass@job-radar.example.com",
    "https://job-radar.example.com?x=1",
    "javascript:alert(1)",
    "job-radar.example.com",
  ];
  for (const origin of accepted) assert.ok(readAuthConfig({ ...valid, AUTH_ORIGIN: origin }), origin);
  for (const origin of rejected) assert.equal(readAuthConfig({ ...valid, AUTH_ORIGIN: origin }), null, origin);
});
