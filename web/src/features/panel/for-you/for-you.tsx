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

import { excludeCompany, setOfferHidden } from "./actions";
import { commonGaps } from "./gaps";
import { candidateKey, offerIdentity, type Candidate, type Fit, type Targets } from "./ranking";
import { useRanking } from "./use-ranking";

const PAGE = 15;

function FitSummary({ fit }: { fit: Fit }) {
  if (fit.percentage === null) {
    return <p className="text-sm text-muted">La oferta no detalla requisitos que se puedan comparar.</p>;
  }
  return (
    <p className="text-sm text-muted">
      <strong className={fit.representative ? "text-brand" : "text-slate-700"}>
        {fit.percentage} % de compatibilidad
      </strong>
      {!fit.representative && " con pocos requisitos reconocidos"}
      {fit.missing.length > 0 && <>. No aparece en tu CV: {fit.missing.join(", ")}</>}
    </p>
  );
}

function CandidateRow({ candidate, fit, heading: Heading = "h2", onHide }: {
  candidate: Candidate;
  fit?: Fit | null;
  heading?: "h2" | "h3";
  onHide: () => void;
}) {
  const { company, title, locations, minYears, salary, isNew, source, job } = candidate;

  return (
    <li className="offer-row">
      <div className="grid min-w-0 gap-1.5">
        <Heading className="offer-title">
          <IntentLink href={offerHref({ source, job })} className="offer-link">{title}</IntentLink>
        </Heading>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
          <CompanyLink name={company} />
          <JobBoardCredit source={source} />
          {isNew && <span className="tag tag-good">Nueva</span>}
          {candidate.zones.includes("remote_unconfirmed") && <span className="tag">España por confirmar</span>}
        </p>
        <OfferFacts locations={locations} years={describeYears(minYears)} salary={salary} />
        {fit && <FitSummary fit={fit} />}
      </div>
      <div className="flex items-center gap-4 sm:flex-col sm:gap-0">
        <IntentLink href={panelOfferHref(source, job)} className="btn" aria-label={`Preparar la solicitud de ${title} en ${company}`}>
          Preparar solicitud
        </IntentLink>
        <button type="button" className="btn-quiet" aria-label={`No me interesa ${title} en ${company}`} onClick={onHide}>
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

/** Quita la oferta al momento; si el servidor falla, vuelve a la lista. */
function useHidden() {
  const [hiding, addHiding] = useOptimistic<string[], string>([], (list, name) => [...list, name]);
  const [last, setLast] = useState<Candidate>();
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();

  const change = (candidate: Candidate, hide: boolean) =>
    startTransition(async () => {
      if (hide) addHiding(offerIdentity(candidate));
      setLast(hide ? candidate : undefined);
      setFailed(false);
      try {
        await setOfferHidden({ company: candidate.company, title: candidate.title }, hide);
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
      } catch {
        setFailed(true);
      }
    });

  return {
    last,
    failed,
    hideCompany,
    isHidden: (candidate: Candidate) => hiding.includes(offerIdentity(candidate)),
    hide: (candidate: Candidate) => change(candidate, true),
    restore: (candidate: Candidate) => change(candidate, false),
  };
}

export function ForYou({ userId, candidates, targets, children }: {
  userId: string;
  candidates: Candidate[];
  targets: Targets;
  /** Otras ofertas, después de la lista principal. */
  children?: ReactNode;
}) {
  const { cv, settling, failed, fits, canSuggest, ai, suggest, ...ranking } = useRanking(userId, candidates, targets);
  const { last, isHidden, hide, restore, hideCompany, failed: hideFailed } = useHidden();
  const ranked = ranking.ranked.filter((candidate) => !isHidden(candidate));
  const suggested = ranking.suggested.filter((candidate) => !isHidden(candidate));
  const [visible, setVisible] = useState(PAGE);

  return (
    <div className="grid gap-9">
      <section aria-labelledby="for-you-heading">
        <h1 id="for-you-heading" className="page-title">Ofertas para ti</h1>
        <p className="note mt-1.5 mb-5" role="status">
          {ranked.length === 0
            ? "Ahora mismo no hay ofertas con tu perfil."
            : `${ranked.length} ofertas de los puestos que buscas, desde tus zonas y sin pedir más años de los que indicas.`}
        </p>
        {cv === null && ranked.length > 0 && (
          <p className="notice-warn mb-5">
            <Link href="/panel/perfil" className="font-semibold underline underline-offset-2">Añade tu CV</Link>{" "}
            para ordenarlas por compatibilidad. Se queda en este navegador.
          </p>
        )}
        {failed && <p role="alert" className="notice-error mb-5">No se pudo comparar tu CV. Recarga la página para volver a intentarlo.</p>}
        {settling && ranked.length > 0 && <OfferListSkeleton rows={Math.min(ranked.length, PAGE)} />}
        {!settling && ranked.length > 0 && (
          <ul className="offer-list">
            {ranked.slice(0, visible).map((candidate) => (
              <CandidateRow key={candidateKey(candidate)} candidate={candidate} fit={fits.get(candidateKey(candidate))} onHide={() => hide(candidate)} />
            ))}
          </ul>
        )}
        {!settling && ranked.length > visible && (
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
            <ul className="offer-list mt-5">
              {suggested.map((candidate) => <CandidateRow key={candidateKey(candidate)} candidate={candidate} heading="h3" onHide={() => hide(candidate)} />)}
            </ul>
          )}
        </section>
      )}

      <div role="status" className="sticky bottom-20 z-20 justify-self-center md:bottom-4">
        {hideFailed ? (
          <p className="toast">No se pudo guardar. Vuelve a intentarlo.</p>
        ) : last && (
          <p className="toast">
            <span className="truncate">Oculta<span className="max-sm:sr-only">: {last.title}</span></span>
            <button type="button" className="min-h-10 shrink-0 cursor-pointer px-2 font-semibold underline underline-offset-2" onClick={() => restore(last)}>
              Deshacer
            </button>
            <button type="button" className="min-h-10 shrink-0 cursor-pointer px-2 font-semibold underline underline-offset-2" aria-label={`No ver más ofertas de ${last.company}`} onClick={() => hideCompany(last.company)}>
              Ocultar la empresa
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
