"use client";

import { useActionState } from "react";

import { Field, FormMessage, SubmitButton } from "../form-controls";
import { SettingsHeader } from "../setting";
import { createAnswer, removeAnswer } from "./actions";
import type { SavedAnswer } from "./profile";

export function AnswersSection({ answers }: { answers: SavedAnswer[] }) {
  const [state, action] = useActionState(createAnswer, null);

  return (
    <section className="card grid gap-5">
      <SettingsHeader title="Respuestas">
        Contesta una vez las preguntas que se repiten, como «¿Por qué te interesa este puesto?», y
        cópialas en cada solicitud.
      </SettingsHeader>

      {answers.length > 0 && (
        <ul className="divide-y divide-slate-200">
          {answers.map(({ id, question, answer }) => (
            <li key={id} className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{question}</p>
                <p className="mt-1 text-sm leading-6 break-words whitespace-pre-line text-slate-600">{answer}</p>
              </div>
              <form action={removeAnswer}>
                <input type="hidden" name="id" value={id} />
                <button className="btn-quiet px-2" aria-label={`Borrar la respuesta a «${question}»`}>
                  Borrar
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <form action={action} className={`grid gap-4 ${answers.length > 0 ? "border-t border-line pt-5" : ""}`}>
        <Field label="Pregunta" name="question" maxLength={200} required />
        <label className="field">
          Tu respuesta
          <textarea className="input min-h-28" name="answer" maxLength={4000} required />
        </label>
        <div className="flex flex-wrap items-center gap-4">
          <SubmitButton>Añadir respuesta</SubmitButton>
          {state && <FormMessage ok={state.ok}>{state.message}</FormMessage>}
        </div>
      </form>
    </section>
  );
}
