"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { createBrowserOllamaModel } from "@/features/ats/review/generative/ollama";

import { loadCv } from "../cv/cv-store";
import { FormMessage } from "../form-controls";
import { CopyButton } from "./copy-button";
import { draftAnswer } from "./draft-answer";
import type { Offer } from "./repository";

const TIMEOUT_MS = 120_000;

function failureText(error: unknown): string {
  const code = (error as { code?: unknown }).code;
  if (code === "ollama-unreachable" || code === "ollama-insecure-context") {
    return "No se encuentra Ollama en este equipo. En el móvil no está disponible.";
  }
  if (code === "ollama-model-missing" || code === "ollama-model-mismatch") {
    return "Ollama responde, pero falta el modelo. Descárgalo con: ollama pull qwen3:4b-instruct";
  }
  return "No se pudo redactar. Vuelve a intentarlo.";
}

export function AnswerDraft({ userId, offer }: { userId: string; offer: Offer }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [needsCv, setNeedsCv] = useState(false);
  const operation = useRef<AbortController | null>(null);

  useEffect(() => () => operation.current?.abort(), []);

  async function draft() {
    operation.current?.abort();
    const controller = new AbortController();
    operation.current = controller;
    setPending(true);
    setProblem(undefined);
    try {
      const cv = await loadCv(userId);
      setNeedsCv(!cv);
      if (!cv) return;
      const result = await draftAnswer(
        createBrowserOllamaModel(),
        { question, cvText: cv.text, offer },
        AbortSignal.any([controller.signal, AbortSignal.timeout(TIMEOUT_MS)]),
      );
      if (controller.signal.aborted) return;
      if (result) setAnswer(result);
      else setProblem("Tu CV no da información para responder a esto. Mejor contéstala tú.");
    } catch (error) {
      if (!controller.signal.aborted) setProblem(failureText(error));
    } finally {
      if (operation.current === controller) setPending(false);
    }
  }

  return (
    <section className="panel-card grid gap-4" aria-labelledby="draft-heading">
      <div>
        <h2 id="draft-heading" className="panel-heading">Redactar con IA</h2>
        <p className="panel-note mt-1">
          Escribe un borrador con tu CV y esta oferta. Usa Ollama en tu ordenador: nada sale de él.
        </p>
      </div>
      <label className="panel-field">
        Pregunta del formulario
        <textarea className="panel-input min-h-20" value={question} maxLength={500} onChange={(event) => setQuestion(event.target.value)} />
      </label>
      <button type="button" className="primary-button min-h-11 justify-self-start disabled:opacity-50" disabled={pending || !question.trim()} onClick={() => void draft()}>
        {pending ? "Redactando…" : "Redactar borrador"}
      </button>
      {needsCv && (
        <p className="ats-detail-notice">
          <Link href="/panel/perfil" className="font-semibold underline underline-offset-2">Añade tu CV</Link>{" "}en este navegador.
        </p>
      )}
      {problem && <FormMessage ok={false}>{problem}</FormMessage>}
      {answer && (
        <div className="grid gap-2">
          <label className="panel-field">
            Borrador: revísalo antes de usarlo
            <textarea className="panel-input min-h-40" value={answer} onChange={(event) => setAnswer(event.target.value)} />
          </label>
          <CopyButton value={answer} label="el borrador" />
        </div>
      )}
    </section>
  );
}
