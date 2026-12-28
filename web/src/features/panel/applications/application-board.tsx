"use client";

import { useOptimistic, useState, useTransition } from "react";

import { removeApplication, updateStatus } from "./actions";
import { ApplicationCard } from "./application-card";
import {
  ACTIVE_STATUSES,
  isActive,
  STATUSES,
  type Application,
  type Status,
} from "./application";
import { describeOutcomes, outcomes } from "./outcomes";
import { NewApplicationForm } from "./new-application-form";

type Change = { id: string; status: Status | null };

export function ApplicationBoard({ applications }: { applications: Application[] }) {
  const [view, setView] = useState<Status | "active" | "finished">("active");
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

  const list = (items: Application[]) => (
    <ul className="grid gap-3">
      {items.map((application) => (
        <ApplicationCard key={application.id} application={application} onChange={(status) => change(application.id, status)} />
      ))}
    </ul>
  );

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tus candidaturas</h1>
          <p className="panel-note mt-1.5">
            {current.length - finished.length} en marcha · {finished.length} {finished.length === 1 ? "terminada" : "terminadas"}
          </p>
          {summary && <p className="panel-note mt-1">{describeOutcomes(summary)}</p>}
        </div>
        <NewApplicationForm />
      </header>

      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filtrar candidaturas">
        {([["active", "En marcha"], ...ACTIVE_STATUSES.map((status) => [status, STATUSES[status]] as const), ["finished", "Terminadas"]] as const).map(([value, label]) => (
          <button key={value} type="button" className="panel-choice shrink-0" aria-pressed={view === value} onClick={() => setView(value)}>
            {label}
            <span className="tabular-nums text-slate-500">
              {value === "active" ? current.length - finished.length : value === "finished" ? finished.length : byStatus(value).length}
            </span>
          </button>
        ))}
      </div>

      {view === "finished" ? (
        finished.length > 0 ? list(finished) : <p className="panel-note">Todavía no hay procesos terminados.</p>
      ) : (
        <div className={view === "active" ? "grid items-start gap-5 md:grid-cols-2 xl:grid-cols-4" : ""}>
          {columns.map((status) => {
            const items = byStatus(status);
            return (
              <section key={status} aria-label={STATUSES[status]} className={view === "active" && items.length === 0 ? "hidden md:block" : ""}>
                {view === "active" && <h2 className="mb-3 text-sm font-semibold">{STATUSES[status]}</h2>}
                {items.length > 0 ? list(items) : <p className="panel-note">Ninguna por ahora.</p>}
              </section>
            );
          })}
        </div>
      )}
      {current.length === 0 && (
        <p className="panel-card panel-note">
          Guarda una oferta desde «Para ti» o añade una que hayas encontrado en otra web.
        </p>
      )}
    </div>
  );
}
