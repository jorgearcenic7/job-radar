"use client";

import { closeForgotten, finishStep, postponeReminder } from "./actions";
import { FORGOTTEN_DAYS, type Reminder } from "./agenda";

const VISIBLE = 3;

export function AgendaList({ reminders, forgotten }: { reminders: Reminder[]; forgotten: number }) {
  if (reminders.length === 0 && forgotten === 0) return null;

  const rest = reminders.slice(VISIBLE);
  return (
    <section className="card" aria-labelledby="agenda-heading">
      <h2 id="agenda-heading" className="heading">Qué toca</h2>
      {reminders.length > 0 && <Reminders items={reminders.slice(0, VISIBLE)} />}
      {rest.length > 0 && (
        <details className="mt-2 border-t border-slate-200">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-slate-600">
            {rest.length === 1 ? "Ver otra" : `Ver otras ${rest.length}`}
          </summary>
          <Reminders items={rest} />
        </details>
      )}
      {forgotten > 0 && (
        <form action={closeForgotten} className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <p className="note min-w-0 flex-1 basis-64">
            {forgotten === 1
              ? `Una candidatura lleva más de ${FORGOTTEN_DAYS} días sin respuesta.`
              : `${forgotten} candidaturas llevan más de ${FORGOTTEN_DAYS} días sin respuesta.`}{" "}
            Si contestan más adelante, volverán a moverse.
          </p>
          <button className="btn">Pasar a «Sin respuesta»</button>
        </form>
      )}
    </section>
  );
}

function Reminders({ items }: { items: Reminder[] }) {
  return (
    <ul className="mt-2 divide-y divide-slate-200">
      {items.map(({ id, company, title, text, planned }) => (
        <li key={id} className="flex items-center justify-between gap-3 py-3 last:pb-0">
          <div className="min-w-0">
            <p className="text-sm font-semibold break-words">{text}</p>
            <a href={`#candidatura-${id}`} className="text-[13px] text-slate-600 underline-offset-2 hover:underline">
              {title} en {company}
            </a>
          </div>
          <form className="shrink-0" action={planned ? finishStep : postponeReminder}>
            <input type="hidden" name="id" value={id} />
            <button className="btn-quiet px-2" aria-label={`${planned ? "Marcar como hecho" : "Recordar en una semana"}: ${title} en ${company}`}>
              {planned ? "Hecho" : "Más tarde"}
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}
