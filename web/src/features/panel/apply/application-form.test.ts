import assert from "node:assert/strict";
import { test } from "node:test";

import { embeddableFormOrigins, embeddedFormUrl } from "./application-form.ts";

test("incrusta los formularios de Greenhouse", () => {
  assert.equal(
    embeddedFormUrl("https://job-boards.greenhouse.io/typeform/jobs/8184931"),
    "https://job-boards.greenhouse.io/embed/job_app?for=typeform&token=8184931",
  );
  assert.equal(
    embeddedFormUrl("https://job-boards.eu.greenhouse.io/acme/jobs/42?gh_src=x"),
    "https://job-boards.eu.greenhouse.io/embed/job_app?for=acme&token=42",
  );
});

test("el resto se abre aparte", () => {
  for (const url of [
    "https://jobs.lever.co/acme/123",
    "https://careers.acme.com/jobs?gh_jid=42",
    "https://job-boards.greenhouse.io/acme",
    "https://job-boards.greenhouse.io.malicioso.com/acme/jobs/42",
    "http://job-boards.greenhouse.io/acme/jobs/42",
    "https://toString/acme/jobs/42",
    "no es una url",
  ]) {
    assert.equal(embeddedFormUrl(url), null, url);
  }
});

test("todo lo que se incrusta está permitido en la CSP", () => {
  const url = embeddedFormUrl("https://boards.greenhouse.io/acme/jobs/42")!;
  assert.ok(embeddableFormOrigins.includes(new URL(url).origin as never));
});
