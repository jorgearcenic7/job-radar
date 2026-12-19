import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { radarOfferHref, readRadarOfferKey } from "./radar-offer.ts";

describe("radar offer link", () => {
  it("round-trips the public offer identity through the URL", () => {
    const href = radarOfferHref("greenhouse", "id con espacios&job=otro");
    const params = Object.fromEntries(new URL(href, "https://radar.test").searchParams);
    assert.deepEqual(Object.keys(params), ["source", "job"]);
    assert.deepEqual(readRadarOfferKey(params), {
      source: "greenhouse",
      job: "id con espacios&job=otro",
    });
  });

  it("rejects missing, repeated, blank or oversized identifiers", () => {
    for (const params of [
      {},
      { source: "greenhouse" },
      { source: ["a", "b"], job: "1" },
      { source: " ", job: "1" },
      { source: "greenhouse", job: "x".repeat(1025) },
      { source: "s".repeat(257), job: "1" },
    ]) {
      assert.equal(readRadarOfferKey(params), null);
    }
  });
});
