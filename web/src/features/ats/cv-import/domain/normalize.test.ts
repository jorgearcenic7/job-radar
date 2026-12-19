import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertEqual, assertGreaterThan } from "../../testing/support.ts";
import { normalizeExtractedText } from "./normalize-extracted-text.ts";

// All texts are fictional.

describe("normalization of extracted text", () => {
  it("unifies line endings", () => {
    assert.equal(
      normalizeExtractedText("Perfil\r\nExperiencia\rFormación").text,
      "Perfil\nExperiencia\nFormación",
    );
  });

  it("expands typographic ligatures so words can be matched", () => {
    const { text, changes } = normalizeExtractedText(
      "Certi\uFB01cación, \uFB02ujos, e\uFB00icient, o\uFB03ce, ba\uFB04e",
    );
    assert.equal(text, "Certificación, flujos, efficient, office, baffle");
    assert.equal(changes.ligatures, 5);
  });

  it("removes soft hyphens and invisible characters inside words", () => {
    const { text, changes } = normalizeExtractedText(
      "Desa\u00ADrrollo de Java\u200BScript\uFEFF",
    );
    assert.equal(text, "Desarrollo de JavaScript");
    assert.equal(changes.softHyphens, 1);
    assert.equal(changes.invisibleCharacters, 2);
  });

  it("turns special spaces into normal spaces", () => {
    assert.equal(
      normalizeExtractedText("React\u00A0y\u202FTypeScript\u2003juntos").text,
      "React y TypeScript juntos",
    );
  });

  it("keeps tabs and the spacing inside lines", () => {
    assert.equal(
      normalizeExtractedText("Empresa\tCargo  2020").text,
      "Empresa\tCargo  2020",
    );
  });

  it("trims trailing spaces and keeps a single blank line between blocks", () => {
    const { text, changes } = normalizeExtractedText(
      "\n\nPerfil   \n\n\n\n\nExperiencia\n\n\n",
    );
    assert.equal(text, "Perfil\n\nExperiencia");
    assert.equal(changes.trailingSpaces, 1);
    assert.equal(changes.blankLines, 3);
  });

  it("leaves clean text untouched and reports no changes", () => {
    const clean =
      "PERFIL\nDesarrolladora web ficticia.\n\nEXPERIENCIA\n- React y Node.js.";
    assertEqual(normalizeExtractedText(clean), {
      text: clean,
      changes: {
        lineEndings: 0,
        ligatures: 0,
        softHyphens: 0,
        invisibleCharacters: 0,
        specialSpaces: 0,
        trailingSpaces: 0,
        blankLines: 0,
      },
    });
  });

  it("never truncates long texts", () => {
    const line =
      "Desarrollé servicios ficticios con Python para el equipo de datos.\n";
    const long = line.repeat(2000);
    assertGreaterThan(long.length, 100_000);
    assert.equal(normalizeExtractedText(long).text, long.trimEnd());
  });
});
