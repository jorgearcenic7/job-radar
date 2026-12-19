import assert from "node:assert/strict";
import { describe, it, beforeEach, afterEach } from "node:test";
import { assertNotIncludes } from "../../testing/support.ts";
import { installPromiseWithResolvers } from "./promise-with-resolvers.ts";

const native = Promise.withResolvers;

function restoreNative() {
  Object.defineProperty(Promise, "withResolvers", {
    value: native,
    writable: true,
    configurable: true,
  });
}

describe("installPromiseWithResolvers", () => {
  afterEach(restoreNative);

  it("keeps the native implementation when the browser has one", () => {
    installPromiseWithResolvers();

    assert.equal(Promise.withResolvers, native);
  });

  describe("in a browser without Promise.withResolvers", () => {
    beforeEach(() => {
      // @ts-expect-error: simula un navegador sin la API (Safari < 17.4, Chrome < 119).
      delete Promise.withResolvers;
      installPromiseWithResolvers();
    });

    it("adds it as a non-enumerable method, like the native one", () => {
      assert.notEqual(Promise.withResolvers, native);
      assertNotIncludes(Object.keys(Promise), "withResolvers");
    });

    it("returns a promise that its resolve function settles", async () => {
      const { promise, resolve } = Promise.withResolvers<string>();
      resolve("leído");

      await promise.then((value) => assert.equal(value, "leído"));
    });

    it("returns a promise that its reject function rejects", async () => {
      const { promise, reject } = Promise.withResolvers<string>();
      reject(new Error("PDF dañado"));

      await assert.rejects(promise, /PDF dañado/);
    });
  });
});
