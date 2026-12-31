import assert from "node:assert/strict";
import { test } from "node:test";

import { activeCv, addCv, EMPTY_LIBRARY, MAX_CVS, toLibrary, withoutCv, type LibraryCv } from "./cv-library.ts";

const cv = (id: string, fileName: string | null = `${id}.pdf`): LibraryCv => ({ id, fileName, text: id, savedAt: "2026-12-31" });

test("el CV único de antes pasa a ser el primero de la lista y sigue en uso", () => {
  const library = toLibrary({ text: "Python", fileName: "cv.pdf", savedAt: "2026-12-30" });
  assert.equal(library.cvs.length, 1);
  assert.equal(activeCv(library)?.text, "Python");
  assert.equal(activeCv(toLibrary(undefined)), null);
});

test("el último añadido queda en uso y el mismo archivo se sustituye", () => {
  const library = addCv(addCv(EMPTY_LIBRARY, cv("en")), cv("es"));
  assert.equal(activeCv(library)?.id, "es");
  const updated = addCv(library, cv("en-2", "en.pdf"));
  assert.deepEqual(updated.cvs.map(({ id }) => id), ["en-2", "es"]);
});

test("los pegados no se pisan entre sí y hay un máximo", () => {
  let library = EMPTY_LIBRARY;
  for (let index = 0; index < MAX_CVS + 1; index += 1) library = addCv(library, cv(String(index), null));
  assert.equal(library.cvs.length, MAX_CVS);
});

test("al quitar el que está en uso pasa a usarse otro", () => {
  const library = addCv(addCv(EMPTY_LIBRARY, cv("en")), cv("es"));
  assert.equal(withoutCv(library, "es").activeId, "en");
  assert.equal(withoutCv(library, "en").activeId, "es");
  assert.equal(withoutCv(withoutCv(library, "en"), "es").activeId, null);
});
