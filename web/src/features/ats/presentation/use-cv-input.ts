"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  analysisInput,
  failureMessage,
  formatMegabytes,
  importBrowserCvFile,
  importLimits,
  reviseText,
  type ImportedCv,
  type ImportOutcome,
} from "../cv-import/index.ts";

type Confirmation = Extract<ImportOutcome, { kind: "needs-confirmation" }>;

function decodeText(buffer: ArrayBuffer): string {
  const [first, second] = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  const encoding = first === 0xff && second === 0xfe
    ? "utf-16le"
    : first === 0xfe && second === 0xff ? "utf-16be" : "utf-8";
  const text = new TextDecoder(encoding, { fatal: true }).decode(buffer);
  if (!text.trim() || text.includes("\0")) throw new Error("invalid-text");
  return text;
}

export function useCvInput(onDocumentChange: () => void) {
  const [text, setText] = useState("");
  const [imported, setImported] = useState<ImportedCv | null>(null);
  const [textFile, setTextFile] = useState<string>();
  const [importing, setImporting] = useState<string>();
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const [notice, setNotice] = useState<{ message: string; error?: true }>();
  const operation = useRef<AbortController | null>(null);
  const pending = useRef<Confirmation | null>(null);

  function closePending() {
    void pending.current?.cancel().catch(() => undefined);
    pending.current = null;
  }

  useEffect(() => () => {
    operation.current?.abort();
    closePending();
  }, []);

  function finishImport(controller: AbortController) {
    if (controller.signal.aborted) return;
    operation.current = null;
    setImporting(undefined);
  }

  function applyDocument(cv: ImportedCv) {
    if (cv.status === "failed") {
      setNotice({ message: failureMessage(cv.failure), error: true });
      return;
    }
    onDocumentChange();
    setImported(cv);
    setTextFile(undefined);
    setText(cv.extractedText);
  }

  async function importFile(file: File) {
    operation.current?.abort();
    closePending();
    setConfirmation(undefined);
    const controller = new AbortController();
    operation.current = controller;
    const { signal } = controller;
    setImporting(file.name);
    setNotice(undefined);
    try {
      if (file.size > importLimits.maxFileBytes) {
        setNotice({ message: `El archivo supera el límite de ${formatMegabytes(importLimits.maxFileBytes)}.`, error: true });
        return;
      }
      if (/\.txt$/i.test(file.name)) {
        const buffer = await file.arrayBuffer();
        signal.throwIfAborted();
        if (buffer.byteLength > importLimits.maxFileBytes) {
          setNotice({ message: `El archivo supera el límite de ${formatMegabytes(importLimits.maxFileBytes)}.`, error: true });
          return;
        }
        const value = decodeText(buffer);
        onDocumentChange();
        setImported(null);
        setTextFile(file.name);
        setText(value);
        return;
      }
      const outcome = await importBrowserCvFile(file, signal);
      if (signal.aborted) {
        if (outcome.kind === "needs-confirmation") await outcome.cancel();
        return;
      }
      if (outcome.kind === "needs-confirmation") {
        pending.current = outcome;
        setConfirmation(outcome);
        setImporting(undefined);
        return;
      }
      if (outcome.kind === "too-large") {
        setNotice({ message: `El archivo supera el límite de ${formatMegabytes(outcome.maxBytes)}.`, error: true });
        return;
      }
      applyDocument(outcome.cv);
    } catch {
      if (!signal.aborted) setNotice({
        message: "No se pudo leer el archivo. Prueba otra copia o pega el texto del CV.",
        error: true,
      });
    } finally {
      if (!pending.current) finishImport(controller);
    }
  }

  async function confirmImport() {
    const question = pending.current;
    const controller = operation.current;
    if (!question || !controller) return;
    pending.current = null;
    setConfirmation(undefined);
    setImporting(question.fileName);
    try {
      const cv = await question.confirm();
      if (!controller.signal.aborted) applyDocument(cv);
    } catch {
      if (!controller.signal.aborted) setNotice({ message: "No se pudo leer el PDF.", error: true });
    } finally {
      finishImport(controller);
    }
  }

  function cancelImport() {
    operation.current?.abort();
    operation.current = null;
    closePending();
    setConfirmation(undefined);
    setImporting(undefined);
    setNotice({ message: "Importación cancelada." });
  }

  /** Recupera un CV ya revisado, sin pisar lo que la persona haya escrito mientras tanto. */
  const restore = useCallback((stored: string, fileName: string | null) => {
    setText((current) => current || stored);
    setTextFile((current) => current ?? fileName ?? undefined);
  }, []);

  function editText(value: string) {
    onDocumentChange();
    setText(value);
  }

  function clear() {
    editText("");
    setImported(null);
    setTextFile(undefined);
    setNotice(undefined);
  }

  const document = imported?.status !== "failed" ? imported : null;
  const input = document && analysisInput(reviseText(document, text));
  return {
    text,
    document,
    fileName: document?.source.fileName ?? textFile,
    blocked: input?.canAnalyze === false && input.reason === "blocked",
    notice,
    importing,
    confirmation,
    importFile,
    confirmImport,
    cancelImport,
    editText,
    restore,
    clear,
  };
}
