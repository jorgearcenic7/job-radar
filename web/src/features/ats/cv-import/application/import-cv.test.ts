import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import {
  any,
  assertContainsEqual,
  assertEqual,
  assertIncludes,
  assertMatchObject,
  itEach,
  objectContaining,
} from "../../testing/support.ts";
import { importCvFile, importLimits } from "./import-cv.ts";
import type { PdfTextItem } from "../domain/assemble-pdf-text.ts";
import {
  CvReadError,
  type CvReaders,
  type PickedFile,
} from "../domain/readers.ts";

import {
  buildCompoundFile,
  buildDocx,
  buildTextPdf,
} from "../../testing/cv-fixtures.ts";

// Readers are simulated here; the real libraries are covered by ../integration.test.ts.

const ascii = (text: string) =>
  Uint8Array.from(text, (char) => char.charCodeAt(0));

function picked(name: string, bytes: Uint8Array, size = bytes.length) {
  const readBytes = mock.fn(async () => bytes);
  const file: PickedFile = { name, size, mimeType: null, readBytes };
  return { file, readBytes };
}

const line = (str: string, y: number, x = 50): PdfTextItem => ({
  str,
  x,
  y,
  width: str.length * 5,
  height: 10,
  hasEOL: false,
});

const cvPage = [
  line("EXPERIENCIA", 780),
  line(
    "Desarrollé el catálogo de una tienda ficticia con React y TypeScript para clientes.",
    766,
  ),
  line("FORMACIÓN", 730),
  line(
    "Grado en Ingeniería Informática por una universidad ficticia de ejemplo.",
    716,
  ),
];

function fakeReaders({
  pages = [cvPage],
  pdfError,
  docxText = "PERFIL\nTexto ficticio del perfil profesional con suficiente contenido.",
  docxError,
}: {
  pages?: PdfTextItem[][];
  pdfError?: unknown;
  docxText?: string;
  docxError?: unknown;
} = {}) {
  const readPages = mock.fn(async () =>
    pages.map((items, index) => ({ pageNumber: index + 1, items })),
  );
  const close = mock.fn(async () => {});
  const openPdf = mock.fn(async () => {
    if (pdfError) throw pdfError;
    return { pageCount: pages.length, readPages, close };
  });
  const readDocx = mock.fn(async () => {
    if (docxError) throw docxError;
    return docxText;
  });
  const readers: CvReaders = { openPdf, readDocx };
  return { readers, readPages, close, openPdf, readDocx };
}

const pdfBytes = () => buildTextPdf([[[50, 780, "Texto"]]]);

describe("CV import", () => {
  it("imports a DOCX through the DOCX reader", async () => {
    const { file } = picked("cv-ficticio.docx", buildDocx(""));
    const outcome = await importCvFile(file, fakeReaders().readers);
    assertMatchObject(outcome, {
      kind: "imported",
      cv: {
        status: any(String),
        source: {
          fileName: "cv-ficticio.docx",
          format: "docx",
          pageCount: null,
        },
        extractedText:
          "PERFIL\nTexto ficticio del perfil profesional con suficiente contenido.",
      },
    });
  });

  it("imports a PDF, assembling its lines and keeping the page count", async () => {
    const { readers, close } = fakeReaders();
    const outcome = await importCvFile(
      picked("cv.pdf", pdfBytes()).file,
      readers,
    );
    if (outcome.kind !== "imported" || outcome.cv.status === "failed")
      throw new Error("unexpected");
    assertMatchObject(outcome.cv.source, { format: "pdf", pageCount: 1 });
    assertIncludes(
      outcome.cv.extractedText,
      "EXPERIENCIA\nDesarrollé el catálogo",
    );
    assert.ok(close.mock.callCount() > 0);
  });

  it("reports a multi-column PDF for review", async () => {
    const twoColumns = [
      line("EXPERIENCIA", 780),
      line("Puesto ficticio", 766),
      line("IDIOMAS", 780, 320),
    ];
    const outcome = await importCvFile(
      picked("cv.pdf", pdfBytes()).file,
      fakeReaders({ pages: [twoColumns] }).readers,
    );
    if (outcome.kind !== "imported" || outcome.cv.status === "failed")
      throw new Error("unexpected");
    assertContainsEqual(
      outcome.cv.issues,
      objectContaining({ code: "reading-order" }),
    );
  });

  it("reads a PDF of exactly the page limit without asking", async () => {
    const pages = Array.from(
      { length: importLimits.pagesBeforeConfirmation },
      () => cvPage,
    );
    const outcome = await importCvFile(
      picked("cv.pdf", pdfBytes()).file,
      fakeReaders({ pages }).readers,
    );
    assert.equal(outcome.kind, "imported");
  });

  it("asks for confirmation before reading a PDF over the page limit, and then reads every page", async () => {
    const pages = Array.from({ length: 25 }, (_, index) => [
      line(`Página ficticia ${index + 1}`, 780),
    ]);
    const { readers, readPages, close } = fakeReaders({ pages });
    const outcome = await importCvFile(
      picked("largo.pdf", pdfBytes()).file,
      readers,
    );
    if (outcome.kind !== "needs-confirmation") throw new Error("unexpected");
    assertMatchObject(outcome, {
      fileName: "largo.pdf",
      pageCount: 25,
      pageLimit: 20,
    });
    assert.equal(readPages.mock.callCount(), 0);

    const cv = await outcome.confirm();
    if (cv.status === "failed") throw new Error("unexpected");
    for (let page = 1; page <= 25; page++)
      assertIncludes(cv.extractedText, `Página ficticia ${page}`);
    assert.ok(close.mock.callCount() > 0);
  });

  it("closes a long PDF without reading it when the user cancels", async () => {
    const pages = Array.from({ length: 21 }, () => cvPage);
    const { readers, readPages, close } = fakeReaders({ pages });
    const outcome = await importCvFile(
      picked("largo.pdf", pdfBytes()).file,
      readers,
    );
    if (outcome.kind !== "needs-confirmation") throw new Error("unexpected");
    await outcome.cancel();
    assert.equal(readPages.mock.callCount(), 0);
    assert.ok(close.mock.callCount() > 0);
  });

  it("rejects files over the size limit without reading them", async () => {
    const { file, readBytes } = picked(
      "enorme.pdf",
      pdfBytes(),
      importLimits.maxFileBytes + 1,
    );
    const outcome = await importCvFile(file, fakeReaders().readers);
    assertEqual(outcome, {
      kind: "too-large",
      fileName: "enorme.pdf",
      byteSize: importLimits.maxFileBytes + 1,
      maxBytes: importLimits.maxFileBytes,
    });
    assert.equal(readBytes.mock.callCount(), 0);
  });

  it("also rejects a file whose content is larger than its declared size", async () => {
    const bytes = new Uint8Array(11);
    const outcome = await importCvFile(
      picked("raro.pdf", bytes, 1).file,
      fakeReaders().readers,
      {
        ...importLimits,
        maxFileBytes: 10,
      },
    );
    assert.equal(outcome.kind, "too-large");
  });

  it("reports unsupported formats and the old Word format without reading them", async () => {
    const { readers, openPdf, readDocx } = fakeReaders();
    assertMatchObject(
      await importCvFile(picked("cv.txt", ascii("Texto plano")).file, readers),
      {
        kind: "imported",
        cv: {
          status: "failed",
          failure: { kind: "unsupported-format", reason: "unknown-signature" },
        },
      },
    );
    assertMatchObject(
      await importCvFile(picked("cv.doc", buildCompoundFile()).file, readers),
      {
        kind: "imported",
        cv: { status: "failed", failure: { kind: "legacy-or-protected-word" } },
      },
    );
    assert.equal(openPdf.mock.callCount(), 0);
    assert.equal(readDocx.mock.callCount(), 0);
  });

  itEach([
    ["password-protected", new CvReadError("password-protected")],
    ["corrupt", new CvReadError("corrupt")],
    ["read-error", new Error("fallo inesperado")],
  ])("reports a PDF that cannot be read as %s", async (kind, error) => {
    const outcome = await importCvFile(
      picked("cv.pdf", pdfBytes()).file,
      fakeReaders({ pdfError: error }).readers,
    );
    assertMatchObject(outcome, {
      kind: "imported",
      cv: { status: "failed", failure: { kind } },
    });
  });

  it("reports a damaged DOCX", async () => {
    const outcome = await importCvFile(
      picked("cv.docx", buildDocx("")).file,
      fakeReaders({ docxError: new CvReadError("corrupt") }).readers,
    );
    assertMatchObject(outcome, { cv: { failure: { kind: "corrupt" } } });
  });

  it("reports a file that cannot be read from the device", async () => {
    const file: PickedFile = {
      name: "cv.pdf",
      size: 10,
      mimeType: null,
      readBytes: async () => {
        throw new Error("sin acceso");
      },
    };
    assertMatchObject(await importCvFile(file, fakeReaders().readers), {
      cv: { status: "failed", failure: { kind: "read-error" } },
    });
  });
});

describe("CV import cancellation", () => {
  it("does not read a file when the import is already cancelled", async () => {
    const { file, readBytes } = picked("cv.pdf", pdfBytes());
    await assert.rejects(
      importCvFile(file, fakeReaders().readers, importLimits, AbortSignal.abort()),
      { name: "AbortError" },
    );
    assert.equal(readBytes.mock.callCount(), 0);
  });

  it("closes an opened PDF without reading pages when cancelled while opening", async () => {
    const controller = new AbortController();
    const { readers, readPages, close, openPdf } = fakeReaders();
    openPdf.mock.mockImplementationOnce(async () => {
      controller.abort();
      return { pageCount: 1, readPages, close };
    });
    await assert.rejects(
      importCvFile(picked("cv.pdf", pdfBytes()).file, readers, importLimits, controller.signal),
      { name: "AbortError" },
    );
    assert.equal(readPages.mock.callCount(), 0);
    assert.equal(close.mock.callCount(), 1);
  });

  it("rejects instead of reporting a damaged PDF when cancelled while reading pages", async () => {
    const controller = new AbortController();
    const { readers, readPages, close } = fakeReaders();
    readPages.mock.mockImplementationOnce(async () => {
      controller.abort();
      throw new Error("lectura interrumpida");
    });
    await assert.rejects(
      importCvFile(picked("cv.pdf", pdfBytes()).file, readers, importLimits, controller.signal),
      { name: "AbortError" },
    );
    assert.equal(close.mock.callCount(), 1);
  });
});
