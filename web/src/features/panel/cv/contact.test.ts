import assert from "node:assert/strict";
import { test } from "node:test";

import { contactFromCv } from "./contact.ts";

test("reconoce los datos de contacto de un CV", () => {
  assert.deepEqual(
    contactFromCv("\nANA PÉREZ GARCÍA\nMadrid | +34 600 000 000 | ana@ejemplo.com\nlinkedin.com/in/ana-perez github.com/anaperez\n2019 - 2023"),
    {
      fullName: "Ana Pérez García",
      email: "ana@ejemplo.com",
      phone: "+34 600 000 000",
      linkedinUrl: "https://www.linkedin.com/in/ana-perez",
      githubUrl: "https://github.com/anaperez",
    },
  );
});

test("no inventa datos: títulos y fechas no son nombres ni teléfonos", () => {
  assert.deepEqual(contactFromCv("Curriculum Vitae\nEXPERIENCIA\n2019 - 2023 2024"), {});
  assert.deepEqual(contactFromCv("Data Engineer\n01/2020 - 05/2021"), {});
});
