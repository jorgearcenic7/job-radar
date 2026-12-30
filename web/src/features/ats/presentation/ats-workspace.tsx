"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { loadCv } from "@/features/panel/cv/cv-store";
import {
  acceptAttribute, extractionCaution, formatMegabytes, importLimits, issueMessage,
} from "../cv-import/index.ts";
import { missingInputs } from "../cv-match/domain/input.ts";
import { AtsResults } from "./ats-results";
import type { RadarOffer } from "./radar-offer";
import { useAtsReview } from "./use-ats-review";
import { useCvInput } from "./use-cv-input";

const progressLabels = {
  analysis: "Comparando el CV con la oferta…",
  semantic: "Buscando más evidencias con IA…",
  advanced: "Buscando más evidencias con Ollama…",
};

export function AtsWorkspace({ offer, offerNotice, cvOwner }: {
  offer: RadarOffer | null;
  offerNotice?: string;
  /** Cuenta con la sesión abierta: su CV guardado en este navegador se propone al entrar. */
  cvOwner?: string;
}) {
  const ats = useAtsReview();
  const cv = useCvInput(ats.reset);
  const { restore } = cv;
  useEffect(() => {
    if (!cvOwner) return;
    let active = true;
    void loadCv(cvOwner).then((stored) => {
      if (active && stored) restore(stored.text, stored.fileName);
    });
    return () => { active = false; };
  }, [cvOwner, restore]);
  const [offerText, setOfferText] = useState(offer?.description ?? "");
  const [submitted, setSubmitted] = useState(false);
  const cvField = useRef<HTMLTextAreaElement>(null);
  const offerField = useRef<HTMLTextAreaElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const analyzed = ats.analysis !== undefined;
  useEffect(() => {
    // En una columna el resultado queda debajo del formulario, fuera de la vista.
    if (analyzed && results.current && results.current.getBoundingClientRect().top > window.innerHeight / 2) {
      results.current.scrollIntoView({ block: "start" });
    }
  }, [analyzed]);
  const missing = missingInputs(cv.text, offerText);
  const cvError = submitted && (missing.includes("cv") || cv.blocked);
  const offerError = submitted && missing.includes("offer");
  const offerChanged = offer !== null && offerText !== (offer.description ?? "");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ats.phase || cv.importing || cv.confirmation || ats.ollama === "checking") return;
    setSubmitted(true);
    if (missing.includes("cv") || cv.blocked) {
      cvField.current?.focus();
      return;
    }
    if (missing.includes("offer")) {
      offerField.current?.focus();
      return;
    }
    void ats.calculate(cv.text, offerText);
  }

  return (
    <div className="ats-workspace">
      <form className="ats-inputs" onSubmit={submit} noValidate>
        <div className="card ats-card">
          <section aria-labelledby="ats-cv-heading" className="ats-input-section">
            <div className="ats-section-heading">
              <h2 id="ats-cv-heading">Tu currículum</h2>
              {(cv.text || cv.fileName) && (
                <button className="btn-quiet" type="button" onClick={cv.clear} disabled={Boolean(cv.importing || cv.confirmation)}>
                  Borrar CV
                </button>
              )}
            </div>
            <div
              className="ats-file"
              onDragOver={(event) => {
                if (event.dataTransfer.types.includes("Files")) {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "copy";
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files[0];
                if (file) void cv.importFile(file);
              }}
            >
              <input
                id="ats-cv-file"
                className="sr-only"
                type="file"
                accept={`${acceptAttribute},.txt,text/plain`}
                aria-describedby="ats-file-hint"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void cv.importFile(file);
                }}
              />
              <label htmlFor="ats-cv-file">
                <span className="ats-file-icon" aria-hidden="true">↑</span>
                <span className="min-w-0">
                  <strong className="block">{cv.fileName ?? "Elegir archivo"}</strong>
                  <span className="ats-description" id="ats-file-hint">
                    PDF, DOCX o TXT de hasta {formatMegabytes(importLimits.maxFileBytes)}
                  </span>
                </span>
              </label>
            </div>
            {cv.importing && (
              <div className="ats-status">
                <p role="status">Leyendo {cv.importing}…</p>
                <button className="btn-quiet" type="button" onClick={cv.cancelImport}>Cancelar importación</button>
              </div>
            )}
            {cv.confirmation && (
              <div className="notice-warn">
                <p role="status">El PDF tiene {cv.confirmation.pageCount} páginas. ¿Quieres leer el documento completo?</p>
                <div className="mt-2 flex flex-wrap gap-3">
                  <button className="btn" type="button" onClick={() => void cv.confirmImport()}>Leer PDF</button>
                  <button className="btn-quiet" type="button" onClick={cv.cancelImport}>Cancelar importación</button>
                </div>
              </div>
            )}
            {cv.notice && (
              <p className={cv.notice.error ? "notice-error" : "notice-warn"} role={cv.notice.error ? "alert" : "status"}>
                {cv.notice.message}
              </p>
            )}
            {cv.document && (
              <>
                <p className="ats-description">{extractionCaution}</p>
                {cv.document.issues.length > 0 && (
                  <ul className="notice-warn list-disc pl-7">
                    {cv.document.issues.map((issue) => <li key={issue.code}>{issueMessage(issue)}</li>)}
                  </ul>
                )}
              </>
            )}
            <label className="ats-label" htmlFor="ats-cv-text">{cv.fileName ? "Texto del CV" : "O pega el texto del CV"}</label>
            <textarea
              id="ats-cv-text"
              className="input"
              rows={5}
              ref={cvField}
              value={cv.text}
              onChange={(event) => cv.editText(event.target.value)}
              placeholder="Experiencia, habilidades y formación…"
              spellCheck={false}
              autoComplete="off"
              aria-invalid={cvError}
              aria-describedby={cvError ? "ats-cv-error" : undefined}
            />
            {cvError && (
              <p id="ats-cv-error" role="alert" className="notice-error">
                {cv.blocked ? "Corrige el texto extraído o pega un CV legible." : "Añade el texto de tu CV."}
              </p>
            )}
          </section>

          <section aria-labelledby="ats-offer-heading" className="ats-input-section">
            <div className="ats-section-heading">
              <h2 id="ats-offer-heading">Oferta</h2>
              <Link href="/" className="btn-quiet">Buscar en el radar</Link>
            </div>
            {offer && (
              <div className="notice">
                <p className="ats-quote-label">{offerChanged ? "Descripción editada" : "Oferta del radar"}</p>
                <p className="font-semibold">{offer.title}</p>
                <p className="ats-description">{offer.company}</p>
                {!offer.description?.trim() && <p className="ats-description">El radar no dispone de la descripción. Pégala debajo.</p>}
              </div>
            )}
            {offerNotice && <p className="notice-warn" role="status">{offerNotice}</p>}
            <label className="ats-label" htmlFor="ats-offer-text">Descripción de la oferta</label>
            <textarea
              id="ats-offer-text"
              className="input"
              rows={5}
              ref={offerField}
              value={offerText}
              onChange={(event) => { setOfferText(event.target.value); ats.reset(); }}
              placeholder="Pega las responsabilidades y los requisitos de la oferta…"
              spellCheck={false}
              autoComplete="off"
              aria-invalid={offerError}
              aria-describedby={offerError ? "ats-offer-error" : undefined}
            />
            {offerError && <p id="ats-offer-error" role="alert" className="notice-error">Añade la descripción de la oferta.</p>}
          </section>

          <div className="ats-input-section">
            {/* Ollama corre en un ordenador: en un móvil no hay nada que conectar. */}
            <label className="ats-advanced pointer-coarse:hidden">
              <input
                type="checkbox"
                checked={ats.ollama === "checking" || ats.ollama === "ready"}
                disabled={Boolean(ats.phase)}
                aria-describedby="ats-ollama-hint"
                onChange={(event) => void ats.toggleOllama(event.target.checked)}
              />
              <span>
                <strong className="block">Revisión avanzada con Ollama</strong>
                <span className="ats-description" id="ats-ollama-hint">Opcional. Envía fragmentos del CV a Ollama en este equipo.</span>
              </span>
            </label>
            {ats.ollama === "checking" && <p className="ats-description" role="status">Comprobando Ollama…</p>}
            {ats.ollama === "ready" && <p className="ats-review-note" role="status">Ollama conectado.</p>}
            {ats.ollamaIssue && <p className="notice-warn" role="status">{ats.ollamaIssue}</p>}
            <button type="submit" className="btn btn-primary w-full" disabled={Boolean(ats.phase || cv.importing || cv.confirmation || ats.ollama === "checking")}>
              Analizar compatibilidad
            </button>
            <p className="ats-description">Tu CV se procesa en este dispositivo.</p>
          </div>
        </div>
      </form>

      <div ref={results} className="min-w-0 scroll-mt-20">
        {ats.phase && (
          <div className="notice ats-status mb-3">
            <div className="min-w-0 flex-1">
              <p role="status">{progressLabels[ats.phase]}</p>
              {ats.phase === "semantic" && ats.download && ats.download.total > 0 && (
                <div className="mt-2">
                  <progress aria-label="Descarga del modelo de IA" max={ats.download.total} value={ats.download.loaded} className="ats-meter" />
                  <p className="ats-description">
                    {formatMegabytes(ats.download.loaded)} de {formatMegabytes(ats.download.total)}
                  </p>
                </div>
              )}
            </div>
            <button type="button" className="btn-quiet" onClick={ats.cancel}>Cancelar análisis</button>
          </div>
        )}
        {ats.cancelled && <p className="notice-warn mb-3" role="status">Análisis cancelado. Se conserva el resultado disponible.</p>}
        {ats.issue && <p className="notice-error mb-3" role="alert">{ats.issue}</p>}
        <AtsResults analysis={ats.analysis} review={ats.review} offerHadNavigation={ats.offerHadNavigation} />
      </div>
    </div>
  );
}
