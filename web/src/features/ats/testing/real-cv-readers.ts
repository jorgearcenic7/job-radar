/*
Lectores de CV reales para las pruebas: son los mismos del navegador, con PDF.js (build «legacy»)
y mammoth. Con Jest, PDF.js tenía que ejecutarse en otro proceso porque solo se publica como
módulos ES; `node:test` los carga directamente, así que aquí no hay ninguna réplica del adaptador.
*/
import type { PickedFile } from "../cv-import/domain/readers.ts";
import { cvReaders } from "../cv-import/infrastructure/cv-readers.ts";
import { createDocxReader } from "../cv-import/infrastructure/docx-reader.ts";

export const realCvReaders = cvReaders;

export const docxReader = createDocxReader();

/** A picked file over fictional bytes. `size` can differ from the bytes to test limits. */
export function pickedFile(
  name: string,
  bytes: Uint8Array,
  size = bytes.length,
): PickedFile {
  return { name, size, mimeType: null, readBytes: async () => bytes };
}
