import type { BrowserFile, PickedFile } from "../domain/readers.ts";

/**
 * Types the file input offers: MIME types and extensions, because browsers do not always report
 * the type of a DOCX. They only filter the picker; the format is identified from the content.
 */
export const acceptedTypes = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pdf",
  ".docx",
];

/** Value for the `accept` attribute of the file input. */
export const acceptAttribute = acceptedTypes.join(",");

/**
 * A file chosen with the file input or dropped on the page, as the import reads it. Its bytes are
 * read only when the import asks for them, after the size check, and stay in the browser.
 */
export function fromBrowserFile(file: BrowserFile): PickedFile {
  return {
    name: file.name,
    size: file.size,
    mimeType: file.type || null,
    readBytes: async () => new Uint8Array(await file.arrayBuffer()),
  };
}
