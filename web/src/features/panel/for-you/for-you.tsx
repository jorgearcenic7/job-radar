"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";

import { CompanyLink } from "@/components/company-link";
import { IntentLink } from "@/components/intent-link";
import { OfferListSkeleton } from "@/components/offer-list-skeleton";
import { JobBoardCredit } from "@/components/job-board-credit";
import { describeYears, OfferFacts } from "@/components/offer-facts";
import { offerHref } from "@/lib/offer-link";

import { panelOfferHref } from "../apply/application-form";

import { excludeCompany, rateOffer, type Verdict } from "./actions";
import type { Rating } from "./accuracy";
import { AccuracyReport } from "./accuracy-report";
import { commonGaps } from "./gaps";
import { candidateKey, offerIdentity, type Candidate, type Fit, type Targets } from "./ranking";
import { useRanking } from "./use-ranking";

const PAGE = 10;
const MAX_FRESH = 10;

function FitSummary({ fit }: { fit: Fit }) {
  if (fit.percentage === null) {
    return <p className="text-sm text-muted">La oferta no detalla requisitos que se puedan comparar.</p>;
  }
  return (
    <p className="text-sm text-muted">
      {fit.representative
        ? <strong className="text-brand">{fit.percentage} % de compatibilidad</strong>
        : "Detalla pocos requisitos para dar un porcentaje fiable"}
      {fit.missing.length > 0 && <>. No aparece en tu CV: {fit.missing.join(", ")}</>}
    </p>
  );
}

function CandidateRow({ candidate, tagNew, fit, onRate }: {
  candidate: Candidate;
  /** Innecesaria dentro de la lista de nuevas. */
  tagNew: boolean;
  fit?: Fit | null;
  onRate: (verdict: Exclude<Verdict, null>) => void;
}) {
  const { company, title, locations, minYears, salary, isNew, source, job } = candidate;

  return (
    <li className="offer-row">
      <div className="grid min-w-0 gap-1.5">
        <h3 className="offer-title">
          <IntentLink href={offerHref({ source, job })} className="offer-link">{title}</IntentLink>
        </h3>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
          <CompanyLink name={company} />
          <JobBoardCredit source={source} />
          {tagNew && isNew && <span className="tag tag-good">Nueva</span>}
          {candidate.zones.includes("remote_unconfirmed") && <span className="tag">España por confirmar</span>}
        </p>
        <OfferFacts locations={locations} years={describeYears(minYears)} salary={salary} />
        {fit && <FitSummary fit={fit} />}
      </div>
      <div className="flex items-center gap-4 sm:flex-col sm:gap-0">
        <button type="button" className="btn" aria-label={`Me interesa ${title} en ${company}`} onClick={() => onRate("interested")}>
          Me interesa
        </button>
        <button type="button" className="btn-quiet" aria-label={`No me interesa ${title} en ${company}`} onClick={() => onRate("dismissed")}>
          No me interesa
        </button>
      </div>
    </li>
  );
}

function CommonGaps({ candidates, fits }: { candidates: Candidate[]; fits: ReadonlyMap<string, Fit | null> }) {
  const { compared, gaps } = commonGaps(candidates, fits);
  if (gaps.length === 0) return null;

  return (
    <section aria-labelledby="gaps-heading" className="card">
      <h2 id="gaps-heading" className="heading">Lo que más te piden y no está en tu CV</h2>
      <p className="note mt-1">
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
            <progress aria-hidden="true" className="bar mt-1.5" value={offers} max={compared} />
          </li>
        ))}
      </ul>
    </section>
  );
}

type Decision = { candidate: Candidate; verdict: Exclude<Verdict, null> };

/** Quita la oferta al momento; si el servidor falla, vuelve a la lista. */
function useDecisions(fits: ReadonlyMap<string, Fit | null>) {
  const [decided, addDecided] = useOptimistic<string[], string>([], (list, name) => [...list, name]);
  const [last, setLast] = useState<Decision>();
  const [hiddenCompany, setHiddenCompany] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();

  const change = (candidate: Candidate, verdict: Verdict) =>
    startTransition(async () => {
      if (verdict) addDecided(offerIdentity(candidate));
      setLast(verdict ? { candidate, verdict } : undefined);
      setHiddenCompany(undefined);
      setFailed(false);
      const fit = fits.get(candidateKey(candidate));
      // Solo el porcentaje que se ha enseñado.
      const shown = fit?.representative ? fit.percentage : null;
      try {
        await rateOffer({ source: candidate.source, job: candidate.job, fit: shown }, verdict);
      } catch {
        setLast(undefined);
        setFailed(true);
      }
    });

  const hideCompany = (company: string) =>
    startTransition(async () => {
      setLast(undefined);
      setFailed(false);
      try {
        await excludeCompany(company);
        setHiddenCompany(company);
      } catch {
        setFailed(true);
      }
    });

  return {
    last,
    hiddenCompany,
    failed,
    hideCompany,
    isDecided: (candidate: Candidate) => decided.includes(offerIdentity(candidate)),
    rate: change,
    undo: (candidate: Candidate) => change(candidate, null),
  };
}

export function ForYou({ userId, candidates, targets, ratings, children }: {
  userId: string;
  candidates: Candidate[];
  targets: Targets;
  ratings: Rating[];
  /** Otras ofertas, después de la lista principal. */
  children?: ReactNode;
}) {
  const { cv, settling, failed, fits, canSuggest, ai, suggest, ...ranking } = useRanking(userId, candidates, targets);
  const { last, hiddenCompany, isDecided, rate, undo, hideCompany, failed: rateFailed } = useDecisions(fits);
  const ranked = ranking.ranked.filter((candidate) => !isDecided(candidate));
  const suggested = ranking.suggested.filter((candidate) => !isDecided(candidate));
  const fresh = ranked.filter(({ isNew }) => isNew).slice(0, MAX_FRESH);
  const rest = ranked.filter((candidate) => !fresh.includes(candidate));
  const [visible, setVisible] = useState(PAGE);
  const rows = (offers: Candidate[], tagNew = true) => (
    <ul className="offer-list">
      {offers.map((candidate) => (
        <CandidateRow key={candidateKey(candidate)} candidate={candidate} tagNew={tagNew} fit={fits.get(candidateKey(candidate))} onRate={(verdict) => rate(candidate, verdict)} />
      ))}
    </ul>
  );

  return (
    <div className="grid gap-9">
      <section aria-labelledby="for-you-heading">
        <h1 id="for-you-heading" className="page-title">Ofertas para ti</h1>
        <p className="note mt-1.5 mb-5" role="status">
          {ranked.length === 0
            ? "Ahora mismo no hay ofertas con tu perfil."
            : "De los puestos y zonas de tu perfil, sin pedir más años de los que indicas."}
        </p>
        {cv === null && ranked.length > 0 && (
          <p className="notice-warn mb-5">
            <Link href="/panel/perfil" className="font-semibold underline underline-offset-2">Añade tu CV</Link>{" "}
            para ordenarlas por compatibilidad. Se queda en este navegador.
          </p>
        )}
        {failed && <p role="alert" className="notice-error mb-5">No se pudo comparar tu CV. Recarga la página para volver a intentarlo.</p>}
        {settling && ranked.length > 0 && <OfferListSkeleton rows={Math.min(ranked.length, PAGE)} />}
        {!settling && fresh.length > 0 && (
          <>
            <h2 className="heading mb-3">Nuevas</h2>
            {rows(fresh, false)}
          </>
        )}
        {!settling && rest.length > 0 && (
          <>
            <h2 className={`heading mb-3 ${fresh.length > 0 ? "mt-8" : ""}`}>
              {fresh.length > 0 ? "Las demás" : "Por compatibilidad"}
            </h2>
            {rows(rest.slice(0, visible))}
          </>
        )}
        {!settling && rest.length > visible && (
          <button type="button" className="btn mt-5" onClick={() => setVisible(visible + PAGE)}>
            Ver más ofertas
          </button>
        )}
      </section>

      {children}

      {!settling && <CommonGaps candidates={ranked} fits={fits} />}

      {!settling && canSuggest && (
        <section aria-labelledby="ai-heading" className="card">
          <h2 id="ai-heading" className="heading">Otras que podrían encajarte</h2>
          <p className="note mt-1">
            Una IA compara el significado de los títulos con los puestos que buscas y encuentra
            ofertas con otro nombre. Funciona en tu dispositivo; la primera vez descarga el modelo.
          </p>
          {(ai === "idle" || ai === "loading") && (
            <button type="button" className="btn btn-primary mt-5" disabled={ai === "loading"} onClick={() => void suggest()}>
              {ai === "loading" ? "Buscando…" : "Buscar con IA"}
            </button>
          )}
          {ai === "unavailable" && <p role="alert" className="notice-error mt-5">La IA no está disponible en este navegador. El resto de ofertas no cambia.</p>}
          {ai === "ready" && (
            <div className="mt-5">{rows(suggested)}</div>
          )}
        </section>
      )}

      <AccuracyReport ratings={ratings} />

      <div role="status" className="sticky bottom-20 z-20 justify-self-center md:bottom-4">
        {rateFailed ? (
          <p className="toast">No se pudo guardar. Vuelve a intentarlo.</p>
        ) : hiddenCompany ? (
          <p className="toast">
            <span className="truncate">Ya no verás ofertas de {hiddenCompany}</span>
            <Link href="/panel/perfil" className="toast-action">Cambiar en Perfil</Link>
          </p>
        ) : last && (
          <p className="toast">
            <span className="truncate">
              {last.verdict === "interested" ? "Guardada" : "Oculta"}
              <span className="max-sm:sr-only">: {last.candidate.title}</span>
            </span>
            <button type="button" className="toast-action" onClick={() => undo(last.candidate)}>
              Deshacer
            </button>
            {last.verdict === "interested" ? (
              <IntentLink href={panelOfferHref(last.candidate.source, last.candidate.job)} className="toast-action">
                Preparar solicitud
              </IntentLink>
            ) : (
              <button type="button" className="toast-action" aria-label={`No ver más ofertas de ${last.candidate.company}`} onClick={() => hideCompany(last.candidate.company)}>
                Ocultar la empresa
              </button>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
