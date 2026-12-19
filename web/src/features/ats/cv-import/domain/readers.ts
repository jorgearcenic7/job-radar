import type { PdfPageItems } from "./assemble-pdf-text.ts";

/** A file the user picked, read only when its bytes are requested. */
export type PickedFile = {
  name: string;
  /** Size declared by the platform, checked before reading. */
  size: number;
  mimeType: string | null;
  readBytes(): Promise<Uint8Array>;
};

/**
 * A file from the browser, chosen with the file input or dropped on the page: only the parts of
 * its `File` that the import uses, so this type does not depend on the DOM.
 */
export type BrowserFile = {
  name: string;
  size: number;
  /** MIME type reported by the browser, or an empty string when it doesn't know it. */
  type: string;
  arrayBuffer(): Promise<ArrayBuffer>;
};

/** An open PDF: the page count is known before any page is read. */
export type PdfDocument = {
  pageCount: number;
  readPages(signal?: AbortSignal): Promise<PdfPageItems[]>;
  close(): Promise<void>;
};

/** Contract of the document readers; the browser provides them and tests can replace them. */
export type CvReaders = {
  openPdf(bytes: Uint8Array): Promise<PdfDocument>;
  /** Plain text of a DOCX. */
  readDocx(bytes: Uint8Array): Promise<string>;
};

export type ReadFailureKind = "password-protected" | "corrupt" | "read-error";

/** Raised by readers when a document cannot be read, with the reason it is reported under. */
export class CvReadError extends Error {
  // Declared field instead of a parameter property, so Node can strip the types and run it.
  readonly kind: ReadFailureKind;

  constructor(kind: ReadFailureKind, options?: { cause?: unknown }) {
    super(kind, options);
    this.kind = kind;
    this.name = "CvReadError";
  }
}
