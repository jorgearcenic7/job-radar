"use client";

import Link from "next/link";
import { useState } from "react";

import { radarOfferHref } from "@/features/ats/presentation/radar-offer";

import { candidateKey, type Candidate, type Fit, type Targets } from "./ranking";
import { useRanking } from "./use-ranking";

const PAGE = 15;

function FitSummary({ fit }: { fit: Fit }) {
  if (fit.percentage === null) {
    return <p className="mt-2 text-[13px] text-slate-500">La oferta no detalla requisitos que se puedan comparar.</p>;
  }
  return (
    <p className="mt-2 text-[13px] leading-5 text-slate-600">
      <strong className={fit.representative ? "text-emerald-800" : "text-slate-700"}>
        {fit.percentage} % de compatibilidad
      </strong>
      {!fit.representative && " con pocos requisitos reconocidos"}
      {fit.missing.length > 0 && <>. No aparece en tu CV: {fit.missing.join(", ")}</>}
    </p>
  );
}

function CandidateRow({ candidate, fit }: { candidate: Candidate; fit?: Fit }) {
  const { company, title, locations, minYears, salary, isNew, source, job } = candidate;
  const details = [
    locations.slice(0, 3).join(" · ") || "Ubicación no indicada",
    minYears === null ? "Años no indicados" : minYears === 0 ? "Sin experiencia mínima" : `${minYears} ${minYears === 1 ? "año" : "años"} mínimo`,
    salary,
  ].filter(Boolean);

  return (
    <li className="job-card">
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="company-name">{company}</span>
          {isNew && <span className="new-badge">Nueva</span>}
          {candidate.zones.includes("remote_unconfirmed") && <span className="openings-badge">España por confirmar</span>}
        </div>
        <h3 className="job-title">{title}</h3>
        <p className="mt-1.5 text-[13px] text-slate-500">{details.join(" · ")}</p>
        {fit && <FitSummary fit={fit} />}
      </div>
      <Link href={radarOfferHref(source, job)} prefetch={false} className="ats-quiet-button shrink-0 self-start sm:self-center" aria-label={`Ver el análisis de ${title} en ${company}`}>
        Ver análisis
      </Link>
    </li>
  );
}

export function ForYou({ userId, candidates, targets }: { userId: string; candidates: Candidate[]; targets: Targets }) {
  const { cv, comparing, failed, fits, ranked, suggested, canSuggest, ai, suggest } = useRanking(userId, candidates, targets);
  const [visible, setVisible] = useState(PAGE);

  return (
    <div className="grid gap-9">
      <section aria-labelledby="for-you-heading">
        <h1 id="for-you-heading" className="text-2xl font-semibold tracking-tight">Ofertas para ti</h1>
        <p className="panel-note mt-1.5 mb-5" role="status">
          {ranked.length === 0
            ? "Ahora mismo no hay ofertas con tu perfil."
            : comparing
              ? "Comparando tu CV con las ofertas…"
              : `${ranked.length} ofertas de los puestos que buscas, desde tus zonas y sin pedir más años de los que indicas.`}
        </p>
        {cv === null && ranked.length > 0 && (
          <p className="ats-detail-notice mb-5">
            <Link href="/panel/perfil" className="font-semibold underline underline-offset-2">Añade tu CV</Link>{" "}
            para ordenarlas por compatibilidad. Se queda en este navegador.
          </p>
        )}
        {failed && <p role="alert" className="ats-error mb-5">No se pudo comparar tu CV. Recarga la página para volver a intentarlo.</p>}
        {ranked.length > 0 && (
          <ul className="job-list">
            {ranked.slice(0, visible).map((candidate) => (
              <CandidateRow key={candidateKey(candidate)} candidate={candidate} fit={fits.get(candidateKey(candidate))} />
            ))}
          </ul>
        )}
        {ranked.length > visible && (
          <button type="button" className="ats-quiet-button mt-5" onClick={() => setVisible(visible + PAGE)}>
            Ver más ofertas
          </button>
        )}
      </section>

      {canSuggest && (
        <section aria-labelledby="ai-heading" className="panel-card">
          <h2 id="ai-heading" className="panel-heading">Otras que podrían encajarte</h2>
          <p className="panel-note mt-1">
            Una IA compara el significado de los títulos con los puestos que buscas y encuentra
            ofertas con otro nombre. Funciona en tu dispositivo; la primera vez descarga el modelo.
          </p>
          {(ai === "idle" || ai === "loading") && (
            <button type="button" className="primary-button mt-5 min-h-11 disabled:opacity-60" disabled={ai === "loading"} onClick={() => void suggest()}>
              {ai === "loading" ? "Buscando…" : "Buscar con IA"}
            </button>
          )}
          {ai === "unavailable" && <p role="alert" className="ats-error mt-5">La IA no está disponible en este navegador. El resto de ofertas no cambia.</p>}
          {ai === "ready" && (
            <ul className="mt-5 divide-y divide-slate-200">
              {suggested.map((candidate) => <CandidateRow key={candidateKey(candidate)} candidate={candidate} />)}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
