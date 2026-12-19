/*
Public API of the CV import: the only entry point other features may use.

The file is read in the user's browser, with PDF.js and mammoth: neither the file nor its text is
sent or stored anywhere. Once read, only the extracted text and a description of the
file remain in memory; the bytes are discarded and the original file is never modified.
*/
import { importCvFile, type ImportOutcome } from "./application/import-cv.ts";
import type { BrowserFile } from "./domain/readers.ts";
import { fromBrowserFile } from "./infrastructure/browser-file.ts";
import { cvReaders } from "./infrastructure/cv-readers.ts";

export { importLimits, type ImportOutcome } from "./application/import-cv.ts";
export {
  analysisInput,
  discardCorrection,
  reviseText,
} from "./domain/imported-cv.ts";
export type { BrowserFile } from "./domain/readers.ts";
export type {
  AnalysisInput,
  CvSource,
  DetectedFormat,
  ExtractionFailure,
  ExtractionIssue,
  ImportedCv,
} from "./domain/types.ts";
export { acceptAttribute } from "./infrastructure/browser-file.ts";
export {
  extractionCaution,
  failureMessage,
  formatMegabytes,
  issueMessage,
  issueTones,
  type NoticeTone,
} from "./presentation/messages.ts";

/** Reads a CV chosen with the file input or dropped on the page, inside the browser. */
export function importBrowserCvFile(file: BrowserFile, signal?: AbortSignal): Promise<ImportOutcome> {
  return importCvFile(fromBrowserFile(file), cvReaders, undefined, signal);
}
