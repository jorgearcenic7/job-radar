"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { JobBoardCredit } from "@/components/job-board-credit";

import { panelOfferHref } from "../apply/application-form";

import { setOfferHidden } from "./actions";
import { commonGaps } from "./gaps";
import { candidateKey, offerIdentity, type Candidate, type Fit, type Targets } from "./ranking";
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

function CandidateRow({ candidate, fit, onHide }: { candidate: Candidate; fit?: Fit; onHide: () => void }) {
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
          <JobBoardCredit source={source} />
        </div>
        <h3 className="job-title">{title}</h3>
        <p className="mt-1.5 text-[13px] text-slate-500">{details.join(" · ")}</p>
        {fit && <FitSummary fit={fit} />}
      </div>
      <div className="flex shrink-0 items-center gap-2 self-start sm:flex-col sm:self-center">
        <Link href={panelOfferHref(source, job)} prefetch={false} className="ats-quiet-button" aria-label={`Preparar la solicitud de ${title} en ${company}`}>
          Preparar solicitud
        </Link>
        <button type="button" className="panel-quiet px-2" aria-label={`No me interesa ${title} en ${company}`} onClick={onHide}>
          No me interesa
        </button>
      </div>
    </li>
  );
}

function CommonGaps({ candidates, fits }: { candidates: Candidate[]; fits: ReadonlyMap<string, Fit> }) {
  const { compared, gaps } = commonGaps(candidates, fits);
  if (gaps.length === 0) return null;

  return (
    <section aria-labelledby="gaps-heading" className="panel-card">
      <h2 id="gaps-heading" className="panel-heading">Lo que más te piden y no está en tu CV</h2>
      <p className="panel-note mt-1">
        De las {compared} ofertas comparadas. Si lo sabes, añádelo a tu CV; si no, ya sabes qué
        aprender antes.
      </p>
      <ul className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {gaps.map(({ label, offers }) => (
          <li key={label} className="text-sm">
            <span className="flex justify-between gap-3">
              <strong className="break-words">{label}</strong>
              <span className="shrink-0 text-slate-600">{offers} ofertas</span>
            </span>
            <progress aria-hidden="true" className="panel-bar mt-1.5" value={offers} max={compared} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Ofertas descartadas en esta visita. Se quitan al momento y se puede deshacer. */
function useHidden() {
  const [hidden, setHidden] = useState<Candidate[]>([]);
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();
  const last = hidden.at(-1);

  const change = (candidate: Candidate, hide: boolean) => {
    const without = (list: Candidate[]) => list.filter((item) => item !== candidate);
    const next = (list: Candidate[]) => (hide ? [...list, candidate] : without(list));
    const undo = (list: Candidate[]) => (hide ? without(list) : [...list, candidate]);
    setHidden(next);
    setFailed(false);
    startTransition(async () => {
      try {
        await setOfferHidden({ company: candidate.company, title: candidate.title }, hide);
      } catch {
        setHidden(undo);
        setFailed(true);
      }
    });
  };

  return {
    last,
    failed,
    isHidden: (candidate: Candidate) =>
      hidden.some((item) => offerIdentity(item) === offerIdentity(candidate)),
    hide: (candidate: Candidate) => change(candidate, true),
    restore: (candidate: Candidate) => change(candidate, false),
  };
}

export function ForYou({ userId, candidates, targets }: { userId: string; candidates: Candidate[]; targets: Targets }) {
  const { cv, comparing, failed, fits, canSuggest, ai, suggest, ...ranking } = useRanking(userId, candidates, targets);
  const { last, isHidden, hide, restore, failed: hideFailed } = useHidden();
  const ranked = ranking.ranked.filter((candidate) => !isHidden(candidate));
  const suggested = ranking.suggested.filter((candidate) => !isHidden(candidate));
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
              <CandidateRow key={candidateKey(candidate)} candidate={candidate} fit={fits.get(candidateKey(candidate))} onHide={() => hide(candidate)} />
            ))}
          </ul>
        )}
        {ranked.length > visible && (
          <button type="button" className="ats-quiet-button mt-5" onClick={() => setVisible(visible + PAGE)}>
            Ver más ofertas
          </button>
        )}
      </section>

      <CommonGaps candidates={ranked} fits={fits} />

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
              {suggested.map((candidate) => <CandidateRow key={candidateKey(candidate)} candidate={candidate} onHide={() => hide(candidate)} />)}
            </ul>
          )}
        </section>
      )}

      <div role="status" className="sticky bottom-4 justify-self-center">
        {hideFailed ? (
          <p className="panel-toast">No se pudo guardar. Vuelve a intentarlo.</p>
        ) : last && (
          <p className="panel-toast">
            <span className="truncate">Oculta: {last.title}</span>
            <button type="button" className="min-h-10 shrink-0 cursor-pointer px-2 font-semibold underline underline-offset-2" onClick={() => restore(last)}>
              Deshacer
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
