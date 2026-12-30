"use client";

import { useOptimistic, useState, useTransition } from "react";

import { removeApplication, updateStatus } from "./actions";
import { ApplicationCard } from "./application-card";
import {
  ACTIVE_STATUSES,
  isActive,
  matchesSearch,
  STATUSES,
  type Application,
  type Status,
} from "./application";
import { describeOutcomes, outcomes } from "./outcomes";
import { NewApplicationForm } from "./new-application-form";

/** Con menos, se encuentran a simple vista. */
const SEARCHABLE_FROM = 8;
const GRID = "grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3";

type Change = { id: string; status: Status | null };

export function ApplicationBoard({ applications, now }: { applications: Application[]; now: string }) {
  const [view, setView] = useState<Status | "active" | "finished">("active");
  const [query, setQuery] = useState("");
  const [, startTransition] = useTransition();
  // La ficha cambia de columna al momento; si el servidor falla, vuelve.
  const [current, apply] = useOptimistic(applications, (list, { id, status }: Change) =>
    status === null
      ? list.filter((application) => application.id !== id)
      : list.map((application) => (application.id === id ? { ...application, status } : application)),
  );

  const change = (id: string, status: Status | null) =>
    startTransition(async () => {
      apply({ id, status });
      await (status === null ? removeApplication(id) : updateStatus(id, status));
    });

  const summary = outcomes(current);
  const finished = current.filter(({ status }) => !isActive(status));
  const byStatus = (status: Status) => current.filter((application) => application.status === status);
  const columns = view === "active" ? ACTIVE_STATUSES : view === "finished" ? [] : [view];

  const found = query.trim() ? current.filter((application) => matchesSearch(application, query.trim())) : null;
  const date = new Date(now);

  const list = (items: Application[], layout = "grid gap-3") => (
    <ul className={layout}>
      {items.map((application) => (
        <ApplicationCard key={application.id} application={application} now={date} onChange={(status) => change(application.id, status)} />
      ))}
    </ul>
  );

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Tus candidaturas</h1>
          <p className="note mt-1.5">
            {current.length - finished.length} en marcha · {finished.length} {finished.length === 1 ? "terminada" : "terminadas"}
          </p>
          {summary && <p className="note mt-1">{describeOutcomes(summary)}</p>}
        </div>
        <NewApplicationForm />
      </header>

      {current.length >= SEARCHABLE_FROM && (
        <input
          type="search"
          className="input w-full"
          placeholder="Buscar por empresa, puesto o notas"
          aria-label="Buscar en tus candidaturas"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      )}

      {found ? (
        <section aria-label="Resultados de la búsqueda" className="grid gap-3">
          <p className="note" role="status">
            {found.length === 0 ? "Ninguna candidatura coincide." : found.length === 1 ? "1 candidatura" : `${found.length} candidaturas`}
          </p>
          {list(found, GRID)}
        </section>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filtrar candidaturas">
            {([["active", "En marcha"], ...ACTIVE_STATUSES.map((status) => [status, STATUSES[status]] as const), ["finished", "Terminadas"]] as const).map(([value, label]) => (
              <button key={value} type="button" className="chip shrink-0" aria-pressed={view === value} onClick={() => setView(value)}>
                {label}
                <span className="tabular-nums text-slate-500">
                  {value === "active" ? current.length - finished.length : value === "finished" ? finished.length : byStatus(value).length}
                </span>
              </button>
            ))}
          </div>

          {view === "finished" ? (
            finished.length > 0 ? list(finished, GRID) : <p className="note">Todavía no hay procesos terminados.</p>
          ) : (
            <div className={view === "active" ? "grid items-start gap-5 md:grid-cols-2 xl:grid-cols-4" : ""}>
              {columns.map((status) => {
                const items = byStatus(status);
                return (
                  <section key={status} aria-label={STATUSES[status]} className={view === "active" && items.length === 0 ? "hidden md:block" : ""}>
                    {view === "active" && <h2 className="mb-3 text-sm font-semibold">{STATUSES[status]}</h2>}
                    {items.length > 0 ? list(items, view === "active" ? undefined : GRID) : <p className="note">Ninguna por ahora.</p>}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}
      {current.length === 0 && (
        <p className="card note">
          Guarda una oferta desde «Para ti» o añade una que hayas encontrado en otra web.
        </p>
      )}
    </div>
  );
}
