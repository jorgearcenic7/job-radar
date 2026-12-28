"use client";

import { finishStep, postponeReminder } from "./actions";
import type { Reminder } from "./agenda";

export function AgendaList({ reminders }: { reminders: Reminder[] }) {
  if (reminders.length === 0) return null;

  return (
    <section className="panel-card" aria-labelledby="agenda-heading">
      <h2 id="agenda-heading" className="panel-heading">Qué toca</h2>
      <ul className="mt-2 divide-y divide-slate-200">
        {reminders.map(({ id, company, title, text, planned }) => (
          <li key={id} className="flex items-center justify-between gap-3 py-3 last:pb-0">
            <div className="min-w-0">
              <p className="text-sm font-semibold break-words">{text}</p>
              <a href={`#candidatura-${id}`} className="text-[13px] text-slate-600 underline-offset-2 hover:underline">
                {title} en {company}
              </a>
            </div>
            <form className="shrink-0" action={planned ? finishStep : postponeReminder}>
              <input type="hidden" name="id" value={id} />
              <button className="panel-quiet px-2" aria-label={`${planned ? "Marcar como hecho" : "Recordar en una semana"}: ${title} en ${company}`}>
                {planned ? "Hecho" : "Más tarde"}
              </button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
