"use client";

import Link from "next/link";
import { useState } from "react";

import type { Offer } from "@/features/offers/repository";

import { CopyButton } from "../apply/copy-button";
import { FormMessage } from "../form-controls";
import type { Ungrounded } from "./grounding";
import type { InterviewQuestion, Rewrite } from "./tasks";
import { useAssistant, type Task } from "./use-assistant";

const TASKS: Record<Task, { label: string; hint: string; action: string }> = {
  summary: {
    label: "Resumen",
    hint: "La oferta en cuatro líneas: qué harás, qué piden, condiciones y qué confirmar.",
    action: "Resumir la oferta",
  },
  answer: {
    label: "Pregunta",
    hint: "Contesta una pregunta del formulario con lo que dice tu CV.",
    action: "Redactar respuesta",
  },
  letter: {
    label: "Presentación",
    hint: "Un mensaje corto para acompañar la candidatura.",
    action: "Escribir mensaje",
  },
  rewrite: {
    label: "Ajustar CV",
    hint: "Reescribe frases de tu CV con las palabras de la oferta, sin añadir nada.",
    action: "Proponer cambios",
  },
  interview: {
    label: "Entrevista",
    hint: "Seis preguntas probables y en qué parte de tu CV apoyarte.",
    action: "Preparar preguntas",
  },
};

function Warnings({ numbers, skills }: Ungrounded) {
  if (numbers.length + skills.length === 0) return null;

  return (
    <div className="notice-warn" role="status">
      <strong>Compruébalo antes de usarlo.</strong>{" "}
      {skills.length > 0 && `Nombra ${skills.join(", ")} y no consta en tu CV. `}
      {numbers.length > 0 && `Estas cifras no salen de tu CV ni de la oferta: ${numbers.join(", ")}.`}
    </div>
  );
}

function Interview({ questions }: { questions: InterviewQuestion[] }) {
  if (questions.length === 0) return <p className="note">El modelo no ha propuesto preguntas. Vuelve a intentarlo.</p>;

  return (
    <ol className="grid list-decimal gap-4 pl-5 text-sm">
      {questions.map(({ question, evidence }) => (
        <li key={question}>
          <p className="font-semibold">{question}</p>
          <p className="mt-1 text-muted">
            {evidence ? `Apóyate en: «${evidence}»` : "Tu CV no dice nada de esto. Prepara una respuesta sincera."}
          </p>
        </li>
      ))}
    </ol>
  );
}

function Rewrites({ changes }: { changes: Rewrite[] }) {
  if (changes.length === 0) {
    return <p className="note">Ningún cambio válido: los que añadían algo que no está en tu CV se descartan.</p>;
  }

  return (
    <ul className="divide-y divide-line">
      {changes.map(({ original, suggestion }) => (
        <li key={original} className="grid gap-1 py-3 text-sm first:pt-0 last:pb-0">
          <p className="text-muted">Ahora: {original}</p>
          <p className="font-medium">Propuesta: {suggestion}</p>
          <div><CopyButton value={suggestion} label="la propuesta" /></div>
        </li>
      ))}
    </ul>
  );
}

/** Necesita Ollama en el propio ordenador: en pantallas táctiles no aparece. */
export function Assistant({ userId, offer }: { userId: string; offer: Offer }) {
  const [task, setTask] = useState<Task>("summary");
  const [question, setQuestion] = useState("");
  const { models, model, chooseModel, running, result, problem, needsCv, run, stop, edit } = useAssistant(userId, offer);
  const { hint, action } = TASKS[task];
  const shown = result?.task === task ? result : undefined;

  return (
    <section className="card grid grid-cols-[minmax(0,1fr)] gap-4 pointer-coarse:hidden" aria-labelledby="assistant-heading">
      <div>
        <h2 id="assistant-heading" className="heading">Asistente</h2>
        <p className="note mt-1">Usa la IA de tu ordenador con Ollama. Tu CV no sale de él.</p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Qué necesitas">
        {(Object.keys(TASKS) as Task[]).map((name) => (
          <button key={name} type="button" className="chip" aria-pressed={task === name} disabled={Boolean(running)} onClick={() => setTask(name)}>
            {TASKS[name].label}
          </button>
        ))}
      </div>
      <p className="note">{hint}</p>

      {task === "answer" && (
        <label className="field">
          Pregunta del formulario
          <textarea className="input min-h-20" value={question} maxLength={500} onChange={(event) => setQuestion(event.target.value)} />
        </label>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" disabled={Boolean(running) || (task === "answer" && !question.trim())} onClick={() => void run(task, question.trim())}>
          {running ? "Pensando…" : action}
        </button>
        {running && <button type="button" className="btn-quiet" onClick={stop}>Parar</button>}
      </div>

      {needsCv && (
        <p className="notice-warn">
          <Link href="/panel/perfil" className="font-semibold underline underline-offset-2">Añade tu CV</Link>{" "}
          en este navegador para usarlo.
        </p>
      )}
      {problem && <FormMessage ok={false}>{problem}</FormMessage>}

      {shown && "text" in shown && (
        <div className="grid gap-3">
          {task === "summary" ? (
            <p className="text-sm leading-6 whitespace-pre-line">{shown.text}</p>
          ) : (
            <label className="field">
              Borrador
              <textarea className="input min-h-48" value={shown.text} readOnly={Boolean(running)} onChange={(event) => edit(event.target.value)} />
            </label>
          )}
          {shown.ungrounded && <Warnings {...shown.ungrounded} />}
          {!running && <div><CopyButton value={shown.text} label="el texto" /></div>}
        </div>
      )}
      {shown?.task === "interview" && <Interview questions={shown.questions} />}
      {shown?.task === "rewrite" && <Rewrites changes={shown.changes} />}

      {models.length > 1 && (
        <label className="field">
          Modelo
          <select className="input" value={model} disabled={Boolean(running)} onChange={(event) => chooseModel(event.target.value)}>
            {models.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      )}
    </section>
  );
}
