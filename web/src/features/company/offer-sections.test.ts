import assert from "node:assert/strict";
import { test } from "node:test";

import { readCompanySections } from "./offer-sections.ts";

const ABOUT = "Faro Pagos ayuda a miles de comercios a cobrar en línea sin pelearse con su banco.";
const offer = (benefits: string, extra = "") => `About Faro Pagos
${ABOUT}
Requirements
- Python
- SQL
${extra}What we offer:
${benefits}
Equal opportunity
We welcome everyone and we do not discriminate against any candidate for any reason.`;

test("saca la presentación y los beneficios, y nada de los requisitos", () => {
  const { about, benefits } = readCompanySections("Faro Pagos, S.L.", [
    offer("- Seguro médico\n- 25 días de vacaciones"),
    offer("- 25 días de vacaciones.\n- Teletrabajo"),
  ]);
  assert.equal(about, ABOUT);
  // Primero lo que se repite en más ofertas.
  assert.deepEqual(benefits, ["25 días de vacaciones", "Seguro médico", "Teletrabajo"]);
});

test("«About the role» no describe a la empresa", () => {
  const text = `About the role
You will own the pipelines that move payments data across the whole company every day.
Requirements
- SQL`;
  assert.deepEqual(readCompanySections("Faro", [text]), { about: null, benefits: [] });
});

test("sin ofertas con secciones no inventa nada", () => {
  assert.deepEqual(readCompanySections("Faro", []), { about: null, benefits: [] });
  assert.deepEqual(readCompanySections("Faro", ["Una descripción en un solo párrafo."]), { about: null, benefits: [] });
});
