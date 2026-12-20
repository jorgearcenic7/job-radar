import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { gate } from "./gate.ts";
import { newSessionToken } from "./session-store.ts";

const split = (path: string): [string, string] => {
  const url = new URL(path, "https://job-radar.example.com");
  return [url.pathname, url.search];
};
const decide = (path: string, cookie?: string, readOwner: (token: string) => Promise<string | null> = async () => null) =>
  gate(...split(path), cookie, readOwner);

describe("gate without a session", () => {
  test("sends every private page to the login, keeping where you were going", async () => {
    const cases: [string, string | null][] = [
      ["/", null],
      ["/?q=data&page=2", "/?q=data&page=2"],
      ["/ats", "/ats"],
      ["/ats?source=greenhouse&job=1", "/ats?source=greenhouse&job=1"],
      ["/cualquier-ruta-futura", "/cualquier-ruta-futura"],
    ];
    for (const [path, next] of cases) {
      assert.deepEqual(await decide(path), { kind: "login", next }, path);
    }
  });

  test("answers 401 on API and model requests without looking up malformed or missing tokens", async () => {
    const unexpectedLookup = async () => assert.fail("unexpected database lookup");
    for (const path of ["/api", "/api/anything", "/semantic/manifest.json", "/semantic/e5-small-x/model/model.onnx.part0"]) {
      for (const cookie of [undefined, "invalid"]) {
        assert.deepEqual(await decide(path, cookie, unexpectedLookup), { kind: "unauthorized" });
      }
    }
  });

  test("rejects malformed cookies", async () => {
    for (const cookie of ["", "1", "admin", "a".repeat(42), `${"a".repeat(42)}%`, "a".repeat(44)]) {
      assert.equal((await decide("/ats", cookie)).kind, "login", cookie);
    }
  });

  test("lets the login flow through", async () => {
    for (const path of ["/login", "/login?error=state", "/auth/github", "/auth/github/callback?code=x&state=y", "/auth/logout"]) {
      assert.deepEqual(await decide(path), { kind: "allow" }, path);
    }
  });

  test("does not treat look-alike paths as public", async () => {
    for (const path of ["/login/../ats", "/loginx", "/login/", "/auth/githubx", "/auth/github/callback/extra", "/auth"]) {
      assert.notEqual((await decide(path)).kind, "allow", path);
    }
  });
});

test("the API requires a session lookup even with a well-formed token", async () => {
  const token = newSessionToken();
  const readOwner = async (value: string) => {
    assert.equal(value, token);
    return "12345";
  };
  for (const path of ["/api", "/api/future"]) {
    assert.deepEqual(await decide(path, token), { kind: "unauthorized" });
    assert.deepEqual(await decide(path, token, readOwner), { kind: "allow" });
  }
});

test("equivalent model paths require the same session lookup", async () => {
  const namespace = "semantic";
  const encodedNamespace = [...namespace].map((character) => "%" + character.charCodeAt(0).toString(16)).join("");
  const pathname = "/semantic/fixture.json";
  const token = newSessionToken();
  const readOwner = async (value: string) => {
    assert.equal(value, token);
    return "12345";
  };
  const paths = [
    pathname,
    "/" + encodedNamespace + "/fixture.json",
    "/" + namespace + encodeURIComponent("/") + "fixture.json",
    pathname.replace(".", "%2E"),
  ];

  for (const path of paths) {
    assert.deepEqual(await decide(path), { kind: "unauthorized" });
    assert.deepEqual(await decide(path, token), { kind: "unauthorized" });
    assert.deepEqual(await decide(path, token, readOwner), { kind: "semantic", pathname });
  }
});

test("classification decodes only once and keeps literal protected prefixes on malformed paths", async () => {
  const encodedSeparator = encodeURIComponent("/");
  const doubleEncodedSeparator = encodeURIComponent(encodedSeparator);
  assert.equal((await decide("/semantic" + doubleEncodedSeparator + "fixture.json")).kind, "login");
  assert.deepEqual(await decide("/semantic/fixture%"), { kind: "unauthorized" });
});

test("a session lookup error prevents resource access", async () => {
  const unavailable = new Error("session database unavailable");
  await assert.rejects(decide("/semantic/fixture.json", newSessionToken(), async () => {
    throw unavailable;
  }), unavailable);
});

test("private page requests with a well-formed token reach the page-level check", async () => {
  const unexpectedLookup = async () => assert.fail("unexpected database lookup in proxy");
  assert.deepEqual(await decide("/ats?source=a&job=1", newSessionToken(), unexpectedLookup), { kind: "allow" });
});
