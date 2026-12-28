"use client";

import Link from "next/link";
import { useActionState } from "react";

import { CompanyLink } from "@/components/company-link";
import { describeDate } from "@/lib/dates";
import { safeExternalUrl } from "@/lib/urls";

import { panelOfferHref } from "../apply/application-form";
import { Field, FormMessage, SubmitButton } from "../form-controls";
import { updateNotes } from "./actions";
import { isActive, STATUSES, type Application, type Status } from "./application";

// Es un día, sin hora ni zona: en otra zona se vería el anterior.
const dayFormat = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat("es", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Madrid",
});

export function ApplicationCard({
  application,
  now,
  onChange,
}: {
  application: Application;
  /** Momento del servidor: así el texto coincide al hidratar. */
  now: Date;
  /** null borra la candidatura. */
  onChange: (status: Status | null) => void;
}) {
  const { id, company, title, offer, location, status, nextStep, nextStepOn, notes, events, updatedAt } = application;
  const changed = describeDate(new Date(events[0]?.occurredAt ?? updatedAt), now);
  const [state, action] = useActionState(updateNotes, null);
  const url = safeExternalUrl(application.url);

  return (
    <li id={`candidatura-${id}`} className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-4 target:border-emerald-700">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 text-sm font-semibold break-words text-muted"><CompanyLink name={company} /></p>
        <p className="shrink-0 text-xs text-slate-500">{changed}</p>
      </div>
      <h3 className="mt-0.5 text-[15px] leading-snug font-semibold break-words">{title}</h3>
      {location && <p className="mt-1 text-xs text-slate-500">{location}</p>}
      {(nextStep || nextStepOn) && (
        <p className="mt-2 text-[13px] text-slate-700">
          <strong>Siguiente:</strong> {nextStep || "revisar"}
          {nextStepOn && (
            <>
              {` · ${dayFormat.format(new Date(nextStepOn))}. `}
              <a href={`/panel/calendario?id=${id}`} className="link">
                Añadir al calendario
              </a>
            </>
          )}
        </p>
      )}

      <select
        className="input mt-3 w-full"
        aria-label={`Estado de ${title} en ${company}`}
        value={status}
        onChange={(event) => onChange(event.target.value as Status)}
      >
        {Object.entries(STATUSES).map(([value, label]) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </select>

      {offer && isActive(status) && (
        <Link href={panelOfferHref(offer.source, offer.job)} prefetch={false} className="link mt-3 inline-block text-sm">
          {status === "interview" ? "Preparar la entrevista" : "Preparar la solicitud"}
        </Link>
      )}

      <details className="mt-2">
        <summary className="flex min-h-10 cursor-pointer items-center text-[13px] font-semibold text-slate-600">
          Notas e historial
        </summary>
        <form action={action} key={`${nextStep}\n${nextStepOn}\n${notes}`} className="mt-2 grid gap-3">
          <input type="hidden" name="id" value={id} />
          <Field label="Siguiente paso" name="nextStep" defaultValue={nextStep} maxLength={200} />
          <Field label="Cuándo" name="nextStepOn" type="date" defaultValue={nextStepOn ?? ""} hint="Te lo recuerda en «Qué toca»." />
          <label className="field">
            Notas
            <textarea className="input min-h-24" name="notes" defaultValue={notes} maxLength={4000} />
          </label>
          <SubmitButton>Guardar notas</SubmitButton>
          {state && <FormMessage ok={state.ok}>{state.message}</FormMessage>}
        </form>
        <ol className="mt-4 grid gap-2 text-xs text-slate-600">
          {events.map((event, index) => (
            <li key={index}>
              <strong>{STATUSES[event.status]}</strong> · {dateFormat.format(new Date(event.occurredAt))}
              {event.origin === "email" && ` · correo: ${event.evidence}`}
            </li>
          ))}
        </ol>
        <div className="mt-3 flex items-center justify-between">
          {url ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className="text-[13px] link">
              Ver la oferta
            </a>
          ) : <span />}
          <button
            type="button"
            className="btn-quiet"
            onClick={() => {
              if (window.confirm(`¿Borrar la candidatura a ${company} y su historial?`)) onChange(null);
            }}
          >
            Borrar
          </button>
        </div>
      </details>
    </li>
  );
}
