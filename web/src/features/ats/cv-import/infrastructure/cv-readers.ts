import type { CvReaders } from "../domain/readers.ts";
import { createDocxReader } from "./docx-reader.ts";
import { createPdfReader } from "./pdf-reader.ts";

/**
 * Readers of the browser. PDF.js and mammoth are loaded only when the first document of their
 * format is opened, so pages that never read a CV do not download them.
 */
export const cvReaders: CvReaders = {
  ...createPdfReader(),
  ...createDocxReader(),
};
