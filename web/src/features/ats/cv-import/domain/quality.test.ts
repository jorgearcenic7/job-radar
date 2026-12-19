import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  any,
  assertEqual,
  assertMatchObject,
  objectContaining,
} from "../../testing/support.ts";
import {
  assessExtraction,
  defaultQualityThresholds,
  documentStatus,
} from "./assess-extraction.ts";

// All texts are fictional.

const fullCv = `PERFIL
Desarrolladora web ficticia con experiencia en comercio electrónico y accesibilidad.

EXPERIENCIA
- Desarrollé el catálogo de una tienda ficticia con React y TypeScript para miles de clientes.
- Configuré la integración continua de tres repositorios del equipo de producto.
- Mejoré el rendimiento de la web y reduje el tiempo de carga de las páginas principales.

FORMACIÓN
Grado en Ingeniería Informática por una universidad ficticia.

IDIOMAS
Inglés: B2`.repeat(2);

const codes = (issues: { code: string; level: string }[]) =>
  issues.map((issue) => `${issue.level}:${issue.code}`);

describe("extraction quality", () => {
  it("reports nothing for a complete text", () => {
    assertEqual(assessExtraction({ format: "docx", text: fullCv }), []);
  });

  it("blocks the analysis when there is no text at all", () => {
    assertEqual(assessExtraction({ format: "docx", text: "" }), [
      { code: "no-text", level: "error", possibleScan: false },
    ]);
  });

  it("treats symbols and punctuation without letters as no text", () => {
    assertEqual(
      codes(assessExtraction({ format: "docx", text: "• • — 2020 · ✉ ☎" })),
      ["error:no-text"],
    );
  });

  it("suggests a possible scan, without asserting it, only when a PDF has no text on any page", () => {
    const issues = assessExtraction({
      format: "pdf",
      text: "",
      pages: [
        { pageNumber: 1, letterCount: 0 },
        { pageNumber: 2, letterCount: 0 },
      ],
    });
    assertEqual(issues, [
      { code: "no-text", level: "error", possibleScan: true },
    ]);
  });

  it("does not block a short CV: it is only an uncertain situation", () => {
    const shortCv =
      "Ana Ficticia\nDesarrolladora web junior\nReact, HTML y CSS\nInglés B1";
    const issues = assessExtraction({ format: "docx", text: shortCv });
    assertEqual(codes(issues), ["uncertain:little-text"]);
    assert.equal(documentStatus(issues), "ready");
  });

  it("marks little text per PDF page as uncertain, not as a scan", () => {
    const issues = assessExtraction({
      format: "pdf",
      text: "Nombre ficticio\nDesarrolladora\nContacto ficticio",
      pages: [
        { pageNumber: 1, letterCount: 20 },
        { pageNumber: 2, letterCount: 20 },
      ],
    });
    assertEqual(issues, [
      objectContaining({
        code: "little-text",
        level: "uncertain",
        lettersPerPage: 20,
      }),
    ]);
  });

  it("warns about PDF pages without text when other pages have text", () => {
    const issues = assessExtraction({
      format: "pdf",
      text: fullCv,
      pages: [
        { pageNumber: 1, letterCount: 900 },
        { pageNumber: 2, letterCount: 0 },
        { pageNumber: 3, letterCount: 0 },
      ],
    });
    assertEqual(issues, [
      { code: "pages-without-text", level: "warning", pages: [2, 3] },
    ]);
    assert.equal(documentStatus(issues), "needs-review");
  });

  it("asks to review the reading order of multi-column pages without blocking", () => {
    const issues = assessExtraction({
      format: "pdf",
      text: fullCv,
      pages: [{ pageNumber: 1, letterCount: 900 }],
      multiColumnPages: [1],
    });
    assertEqual(issues, [
      { code: "reading-order", level: "warning", pages: [1] },
    ]);
    assert.equal(documentStatus(issues), "needs-review");
  });

  it("ignores a few unreadable symbols, such as icons from a font", () => {
    const withIcons = `\uE0B0 600 000 000\n\uE0BE correo@example.com\n${fullCv}`;
    assertEqual(assessExtraction({ format: "pdf", text: withIcons }), []);
  });

  it("warns when a noticeable share of characters cannot be read", () => {
    const damaged = fullCv.replace(/[aeo]/g, (char, index) =>
      index % 5 === 0 ? "\uFFFD" : char,
    );
    const issues = assessExtraction({ format: "pdf", text: damaged });
    assertEqual(codes(issues), ["warning:unreadable-characters"]);
    assertMatchObject(issues[0], { ratio: any(Number) });
  });

  it("blocks the analysis when most characters cannot be read", () => {
    const garbled = fullCv.replace(/[a-záéíóú]/g, "\uFFFD");
    const issues = assessExtraction({ format: "pdf", text: garbled });
    assertEqual(codes(issues), ["error:unreadable-characters"]);
    assert.equal(documentStatus(issues), "blocked");
  });

  it("does not treat missing section headings as an extraction problem", () => {
    const noHeadings = fullCv.replace(/^[A-ZÁÉÍÓÚ]+$/gm, "");
    assertEqual(assessExtraction({ format: "docx", text: noHeadings }), []);
  });

  it("accepts other thresholds", () => {
    const withIcons = `\uE0B0 600 000 000\n${fullCv}`;
    const strict = {
      ...defaultQualityThresholds,
      unreadableWarningRatio: 0.0001,
    };
    assertEqual(
      codes(assessExtraction({ format: "pdf", text: withIcons }, strict)),
      ["warning:unreadable-characters"],
    );
  });

  it("lists errors before warnings", () => {
    const issues = assessExtraction({
      format: "pdf",
      text: "\uFFFD\uFFFD\uFFFD ab",
      pages: [
        { pageNumber: 1, letterCount: 2 },
        { pageNumber: 2, letterCount: 0 },
      ],
      multiColumnPages: [1],
    });
    assertEqual(codes(issues), [
      "error:unreadable-characters",
      "warning:pages-without-text",
      "warning:reading-order",
    ]);
  });

  it("lists warnings before uncertain situations", () => {
    const issues = assessExtraction({
      format: "pdf",
      text: "Nombre ficticio",
      pages: [{ pageNumber: 1, letterCount: 14 }],
      multiColumnPages: [1],
    });
    assertEqual(codes(issues), [
      "warning:reading-order",
      "uncertain:little-text",
    ]);
  });

  it("does not add the little-text note when an error already blocks the document", () => {
    assertEqual(
      codes(assessExtraction({ format: "docx", text: "\uFFFD\uFFFD ab" })),
      ["error:unreadable-characters"],
    );
  });
});

describe("document status", () => {
  it("is ready without issues or with uncertain situations only", () => {
    assert.equal(documentStatus([]), "ready");
    assert.equal(
      documentStatus([
        {
          code: "little-text",
          level: "uncertain",
          letters: 10,
          lettersPerPage: null,
        },
      ]),
      "ready",
    );
  });
});
