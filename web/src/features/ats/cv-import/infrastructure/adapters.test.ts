import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import {
  assertEqual,
  assertMatchObject,
  itEach,
} from "../../testing/support.ts";

import { CvReadError } from "../domain/readers.ts";
import {
  acceptAttribute,
  acceptedTypes,
  fromBrowserFile,
} from "./browser-file.ts";
import { createDocxReader } from "./docx-reader.ts";
import { createPdfReader, type PdfjsModule } from "./pdf-reader.ts";

// ---------------------------------------------------------------- PDF.js adapter

function fakePdfjs({ error }: { error?: unknown } = {}) {
  const destroy = mock.fn(async () => {});
  const doc = {
    numPages: 2,
    getPage: mock.fn(async (pageNumber: number) => ({
      getTextContent: async () => ({
        items: [
          {
            str: `Texto ${pageNumber}`,
            transform: [1, 0, 0, 1, 50, 700],
            width: 40,
            height: 10,
            hasEOL: true,
          },
          // Marked content items carry no text and are skipped.
          { type: "beginMarkedContent", id: "x" },
        ],
      }),
    })),
  };
  const getDocument = mock.fn<(options: object) => unknown>(() => ({
    promise: error ? Promise.reject(error) : Promise.resolve(doc),
    destroy,
  }));
  const pdfjs = {
    getDocument,
    VerbosityLevel: { ERRORS: 0 },
  } as unknown as PdfjsModule;
  return { pdfjs, getDocument, destroy };
}

describe("PDF reader", () => {
  it("loads PDF.js only when a PDF is opened, and only once", async () => {
    const { pdfjs } = fakePdfjs();
    const load = mock.fn(async () => pdfjs);
    const reader = createPdfReader(load);
    assert.equal(load.mock.callCount(), 0);
    await reader.openPdf(new Uint8Array([1]));
    await reader.openPdf(new Uint8Array([1]));
    assert.equal(load.mock.callCount(), 1);
  });

  it("opens documents without any resource URL, fetching or WebAssembly, and logs only errors", async () => {
    const { pdfjs, getDocument } = fakePdfjs();
    const bytes = new Uint8Array([1, 2, 3]);
    await createPdfReader(async () => pdfjs).openPdf(bytes);
    assert.equal(getDocument.mock.callCount(), 1);
    assertEqual(getDocument.mock.calls[0].arguments, [
      {
        data: bytes,
        disableAutoFetch: true,
        disableStream: true,
        disableRange: true,
        useWorkerFetch: false,
        useWasm: false,
        useSystemFonts: false,
        enableXfa: false,
        verbosity: 0,
      },
    ]);
  });

  it("reports the page count, maps text items and skips items without text", async () => {
    const { pdfjs, destroy } = fakePdfjs();
    const document = await createPdfReader(async () => pdfjs).openPdf(
      new Uint8Array([1]),
    );
    assert.equal(document.pageCount, 2);
    assertEqual(await document.readPages(), [
      {
        pageNumber: 1,
        items: [
          {
            str: "Texto 1",
            x: 50,
            y: 700,
            width: 40,
            height: 10,
            hasEOL: true,
          },
        ],
      },
      {
        pageNumber: 2,
        items: [
          {
            str: "Texto 2",
            x: 50,
            y: 700,
            width: 40,
            height: 10,
            hasEOL: true,
          },
        ],
      },
    ]);
    await document.close();
    assert.ok(destroy.mock.callCount() > 0);
  });

  // Entre páginas el lector cede el turno al navegador: el orden y los errores no cambian.
  it("reads pages in order and stops at the first page that fails", async () => {
    const getPage = mock.fn(async (pageNumber: number) => {
      if (pageNumber === 2)
        throw Object.assign(new Error("fallo"), {
          name: "UnknownErrorException",
        });
      return { getTextContent: async () => ({ items: [] }) };
    });
    const pdfjs = {
      getDocument: () => ({
        promise: Promise.resolve({ numPages: 3, getPage }),
        destroy: async () => {},
      }),
    } as unknown as PdfjsModule;
    const document = await createPdfReader(async () => pdfjs).openPdf(
      new Uint8Array([1]),
    );
    await assert.rejects(document.readPages(), (error) => {
      assertEqual(error, new CvReadError("read-error"));
      return true;
    });
    assertEqual(
      getPage.mock.calls.map((call) => call.arguments),
      [[1], [2]],
    );
  });

  itEach([
    ["PasswordException", "password-protected"],
    ["InvalidPDFException", "corrupt"],
    ["UnknownErrorException", "read-error"],
  ])("turns %s into a %s read error", async (name, kind) => {
    const error = Object.assign(new Error("fallo"), { name });
    const { pdfjs, destroy } = fakePdfjs({ error });
    const opening = createPdfReader(async () => pdfjs).openPdf(
      new Uint8Array([1]),
    );
    await assert.rejects(opening, (error) => {
      assertEqual(error, new CvReadError(kind as CvReadError["kind"]));
      return true;
    });
    assert.ok(destroy.mock.callCount() > 0);
  });
});

// ---------------------------------------------------------------- mammoth adapter

describe("DOCX reader", () => {
  function fakeMammoth(html: string | Error) {
    const convertToHtml = mock.fn<
      (input: unknown, options: unknown) => Promise<{ value: string }>
    >(async () => {
      if (html instanceof Error) throw html;
      return { value: html };
    });
    const imgElement = mock.fn((convert: unknown) => ({ convert }));
    return {
      mammoth: { convertToHtml, images: { imgElement } },
      convertToHtml,
    };
  }

  it("returns plain text converted from the HTML, never the HTML", async () => {
    const { mammoth } = fakeMammoth("<h1>PERFIL</h1><p>Uno<br />Dos</p>");
    const text = await createDocxReader(async () => mammoth as never).readDocx(
      new Uint8Array([1]),
    );
    assert.equal(text, "PERFIL\nUno\nDos");
  });

  it("passes the document as an ArrayBuffer and never reads images", async () => {
    const { mammoth, convertToHtml } = fakeMammoth("<p>Texto</p>");
    const bytes = new Uint8Array([1, 2, 3]);
    await createDocxReader(async () => mammoth as never).readDocx(bytes);
    const [input, options] = convertToHtml.mock.calls[0].arguments as [
      { arrayBuffer: ArrayBuffer },
      {
        convertImage: {
          convert: (image: { read: () => unknown }) => Promise<unknown>;
        };
      },
    ];
    assertEqual(new Uint8Array(input.arrayBuffer), bytes);

    const image = { read: mock.fn(), contentType: "image/png" };
    await options.convertImage
      .convert(image)
      .then((value) => assertEqual(value, { src: "" }));
    assert.equal(image.read.mock.callCount(), 0);
  });

  it("reports a document mammoth cannot open as damaged", async () => {
    const { mammoth } = fakeMammoth(
      new Error("Can't find end of central directory"),
    );
    await assert.rejects(
      createDocxReader(async () => mammoth as never).readDocx(
        new Uint8Array([1]),
      ),
      (error) => {
        assertEqual(error, new CvReadError("corrupt"));
        return true;
      },
    );
  });
});

// ---------------------------------------------------------------- browser file

describe("Browser file", () => {
  it("offers PDF and DOCX in the file input, by MIME type and by extension", () => {
    assertEqual(acceptedTypes, [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ".pdf",
      ".docx",
    ]);
    assert.equal(acceptAttribute, acceptedTypes.join(","));
  });

  it("describes the file and reads its bytes only on demand", async () => {
    const file = new File(
      [new Uint8Array([37, 80, 68, 70])],
      "cv-ficticio.pdf",
      { type: "application/pdf" },
    );
    const arrayBuffer = mock.method(file, "arrayBuffer");
    const picked = fromBrowserFile(file);
    assertMatchObject(picked, {
      name: "cv-ficticio.pdf",
      size: 4,
      mimeType: "application/pdf",
    });
    assert.equal(arrayBuffer.mock.callCount(), 0);
    assertEqual(await picked.readBytes(), new Uint8Array([37, 80, 68, 70]));
    assert.equal(arrayBuffer.mock.callCount(), 1);
  });

  it("reports an unknown MIME type as null, as browsers often do for a DOCX", () => {
    const file = new File([new Uint8Array([80, 75, 3, 4])], "cv.docx");
    assert.equal(fromBrowserFile(file).mimeType, null);
  });
});
