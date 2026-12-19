import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertEqual, assertMatchObject } from "../../testing/support.ts";
import {
  analysisInput,
  createImportedCv,
  discardCorrection,
  failedImport,
  reviseText,
} from "./imported-cv.ts";
import type { CvSource, ReadableFormat } from "./types.ts";

// All documents and texts are fictional.

const source: CvSource & { format: ReadableFormat } = {
  fileName: "cv-ficticio.pdf",
  format: "pdf",
  byteSize: 48_000,
  pageCount: 1,
};

const extractedCv = `PERFIL
Desarrolladora web ficticia con experiencia en comercio electrónico y accesibilidad.

EXPERIENCIA
- Desarrollé el catálogo de una tienda ficticia con React y TypeScript para miles de clientes.
- Configuré la integración continua de tres repositorios del equipo de producto.
- Mejoré el rendimiento de la web y reduje el tiempo de carga de las páginas principales.

FORMACIÓN
Grado en Ingeniería Informática por una universidad ficticia.`;

const ready = () =>
  createImportedCv(source, {
    text: `${extractedCv}\r\nCerti\uFB01cación ficticia`,
    pages: [{ pageNumber: 1, letterCount: 600 }],
  });

describe("imported CV", () => {
  it("keeps the normalized extracted text, the changes made and the status", () => {
    const cv = ready();
    // `assert.equal` ya acota el tipo de `cv` a un documento leído.
    assert.equal(cv.status, "ready");
    assert.equal(cv.extractedText, `${extractedCv}\nCertificación ficticia`);
    assertMatchObject(cv.normalization, { lineEndings: 1, ligatures: 1 });
    assert.equal(cv.correctedText, null);
    assertEqual(cv.issues, []);
  });

  it("stores a correction apart from the extracted text, without changing the original", () => {
    const cv = ready();
    const corrected = reviseText(cv, "Texto corregido por la usuaria ficticia");
    if (cv.status === "failed" || corrected.status === "failed")
      throw new Error("unexpected");
    assert.equal(
      corrected.correctedText,
      "Texto corregido por la usuaria ficticia",
    );
    assert.equal(corrected.extractedText, cv.extractedText);
    assert.equal(cv.correctedText, null);
  });

  it("forgets a correction identical to the extracted text", () => {
    const cv = ready();
    if (cv.status === "failed") throw new Error("unexpected");
    const same = reviseText(cv, cv.extractedText);
    if (same.status === "failed") throw new Error("unexpected");
    assert.equal(same.correctedText, null);
  });

  it("can discard a correction", () => {
    const corrected = reviseText(ready(), "Otro texto");
    const restored = discardCorrection(corrected);
    if (restored.status === "failed") throw new Error("unexpected");
    assert.equal(restored.correctedText, null);
  });

  it("analyzes the extracted text when there is no correction", () => {
    const cv = ready();
    if (cv.status === "failed") throw new Error("unexpected");
    assertEqual(analysisInput(cv), {
      canAnalyze: true,
      text: cv.extractedText,
      usesCorrection: false,
    });
  });

  it("analyzes the corrected text when there is one", () => {
    assertEqual(analysisInput(reviseText(ready(), "Texto revisado ficticio")), {
      canAnalyze: true,
      text: "Texto revisado ficticio",
      usesCorrection: true,
    });
  });

  it("allows the analysis of a document that needs review", () => {
    const cv = createImportedCv(source, {
      text: extractedCv,
      pages: [{ pageNumber: 1, letterCount: 600 }],
      multiColumnPages: [1],
    });
    assert.equal(cv.status, "needs-review");
    assert.equal(analysisInput(cv).canAnalyze, true);
  });

  it("blocks a document without usable text until the user writes it", () => {
    const scanned = createImportedCv(source, {
      text: "",
      pages: [{ pageNumber: 1, letterCount: 0 }],
    });
    assert.equal(scanned.status, "blocked");
    assertEqual(analysisInput(scanned), {
      canAnalyze: false,
      reason: "blocked",
    });

    const typed = reviseText(
      scanned,
      "CV escrito a mano por la usuaria ficticia",
    );
    assertEqual(analysisInput(typed), {
      canAnalyze: true,
      text: "CV escrito a mano por la usuaria ficticia",
      usesCorrection: true,
    });
  });

  it("does not analyze an empty correction", () => {
    assertEqual(analysisInput(reviseText(ready(), "   \n ")), {
      canAnalyze: false,
      reason: "empty-correction",
    });
  });

  it("represents a file that could not be read, which cannot be corrected or analyzed", () => {
    const failed = failedImport(
      { ...source, pageCount: null },
      { kind: "password-protected" },
    );
    assertEqual(failed, {
      status: "failed",
      source: { ...source, pageCount: null },
      failure: { kind: "password-protected" },
    });
    assert.equal(reviseText(failed, "texto"), failed);
    assertEqual(analysisInput(failed), { canAnalyze: false, reason: "failed" });
  });
});
