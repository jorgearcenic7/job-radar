"use client";

import { useEffect, useRef, useState } from "react";

import { assertBrowserContext } from "@/features/ats/review/generative/ollama";

import { loadCv } from "../cv/cv-store";
import { findUngrounded, type Ungrounded } from "./grounding";
import { completeJson, listLocalModels, streamText } from "./local-model";
import {
  INTERVIEW_FORMAT,
  interviewPrompt,
  readInterview,
  readRewrites,
  REWRITE_FORMAT,
  rewritePrompt,
  textPrompt,
  type AssistantInput,
  type InterviewQuestion,
  type Rewrite,
  type TextTask,
} from "./tasks";

const TIMEOUT_MS = 180_000;
const MODEL_KEY = "job-radar:assistant-model";

export type Task = TextTask | "interview" | "rewrite";

export type Result =
  | { task: TextTask; text: string; ungrounded: Ungrounded | null }
  | { task: "interview"; questions: InterviewQuestion[] }
  | { task: "rewrite"; changes: Rewrite[] };

function failureText(error: unknown): string {
  const { code, name } = error as { code?: unknown; name?: unknown };
  if (code === "ollama-unreachable" || code === "ollama-insecure-context") {
    return "No se encuentra Ollama en este equipo. Ábrelo y vuelve a intentarlo. En el móvil no está disponible.";
  }
  if (code === "assistant-no-models") {
    return "Ollama funciona, pero no tiene ningún modelo. Descarga uno con: ollama pull qwen3:4b-instruct";
  }
  if (name === "TimeoutError") return "El modelo tarda demasiado en este equipo. Prueba con uno más pequeño.";
  return "El modelo no ha dado una respuesta válida. Vuelve a intentarlo o cambia de modelo.";
}

// Solo una preferencia: si el navegador no la guarda, se usa el primero.
function savedModel(): string | null {
  try {
    return localStorage.getItem(MODEL_KEY);
  } catch {
    return null;
  }
}

export function useAssistant(userId: string, offer: AssistantInput["offer"]) {
  const [models, setModels] = useState<string[]>([]);
  const [model, setModel] = useState<string>();
  const [running, setRunning] = useState<Task>();
  const [result, setResult] = useState<Result>();
  const [problem, setProblem] = useState<string>();
  const [needsCv, setNeedsCv] = useState(false);
  const operation = useRef<AbortController | null>(null);

  useEffect(() => () => operation.current?.abort(), []);

  function chooseModel(name: string) {
    setModel(name);
    try {
      localStorage.setItem(MODEL_KEY, name);
    } catch {
      // Se mantiene la elección en esta visita.
    }
  }

  async function findModel(signal: AbortSignal): Promise<string> {
    assertBrowserContext();
    const installed = await listLocalModels(signal);
    if (installed.length === 0) {
      throw Object.assign(new Error("assistant-no-models"), { code: "assistant-no-models" });
    }
    setModels(installed);
    const chosen = [model, savedModel()].find((name) => name && installed.includes(name)) ?? installed[0];
    setModel(chosen);
    return chosen;
  }

  async function execute(task: Task, question: string, signal: AbortSignal) {
    // El resumen solo lee la oferta; el resto parte del CV.
    const cv = task === "summary" ? null : await loadCv(userId);
    if (task !== "summary" && !cv) {
      setNeedsCv(true);
      return;
    }
    const cvText = cv?.text ?? "";
    const input = { cvText, offer, question };
    const chosen = await findModel(signal);

    if (task === "interview") {
      const output = await completeJson(chosen, interviewPrompt(input), INTERVIEW_FORMAT, signal);
      setResult({ task, questions: readInterview(output, cvText) });
    } else if (task === "rewrite") {
      const output = await completeJson(chosen, rewritePrompt(input), REWRITE_FORMAT, signal);
      setResult({ task, changes: readRewrites(output, cvText) });
    } else {
      const show = (text: string) => {
        if (!signal.aborted) setResult({ task, text, ungrounded: null });
      };
      const text = await streamText(chosen, textPrompt(task, input), show, signal);
      const sources = `${offer.description}\n${question}`;
      setResult({
        task,
        text,
        ungrounded: task === "summary" ? null : findUngrounded(text, cvText, sources),
      });
    }
  }

  async function run(task: Task, question = "") {
    operation.current?.abort();
    const controller = new AbortController();
    operation.current = controller;
    setRunning(task);
    setResult(undefined);
    setProblem(undefined);
    setNeedsCv(false);
    try {
      await execute(
        task,
        question,
        AbortSignal.any([controller.signal, AbortSignal.timeout(TIMEOUT_MS)]),
      );
    } catch (error) {
      if (!controller.signal.aborted) setProblem(failureText(error));
    } finally {
      if (operation.current === controller) setRunning(undefined);
    }
  }

  return {
    models,
    model,
    chooseModel,
    running,
    result,
    problem,
    needsCv,
    run,
    stop: () => {
      operation.current?.abort();
      setRunning(undefined);
    },
    edit: (text: string) =>
      setResult((current) => (current && "text" in current ? { ...current, text } : current)),
  };
}
