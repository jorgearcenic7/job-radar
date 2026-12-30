"use client";

import { useEffect, useRef, useState } from "react";
import type { AnalysisResult } from "../cv-match/domain/types.ts";
import { analyzeInBrowser } from "../cv-match/infrastructure/browser-match.ts";
import {
  checkBrowserOllama,
  createBrowserOllamaModel,
  runLocalAtsReview,
  subscribeEmbeddingDownload,
  type HybridReview,
  type ReviewerReport,
} from "../review/index.ts";

type Phase = "analysis" | "semantic" | "advanced";
type OllamaStatus = "off" | "checking" | "ready" | "failed";

function connectionMessage(code?: string) {
  if (code === "ollama-model-missing" || code === "ollama-model-mismatch") {
    return "Ollama necesita el modelo qwen3:4b-instruct cuantizado en Q4_K_M.";
  }
  return "Ollama no está disponible. Comprueba que está abierto y el permiso de conexión local. Puedes continuar sin él.";
}

export function reviewerMessage(report: ReviewerReport): string | undefined {
  if (report.status !== "failed" && report.status !== "timed-out") return;
  const label = report.kind === "generative" ? "Ollama" : "La revisión con IA";
  if (report.status === "timed-out") return `${label} agotó el tiempo de revisión. Se conserva el análisis disponible.`;
  if (report.kind === "generative") return connectionMessage(report.errorCode);
  return "No se pudo completar la revisión con IA. Se conserva el resultado del análisis.";
}

export function useAtsReview() {
  const [analysis, setAnalysis] = useState<AnalysisResult>();
  const [review, setReview] = useState<HybridReview>();
  const [phase, setPhase] = useState<Phase>();
  const [download, setDownload] = useState<{ loaded: number; total: number }>();
  const [issue, setIssue] = useState<string>();
  const [cancelled, setCancelled] = useState(false);
  const [offerHadNavigation, setOfferHadNavigation] = useState(false);
  const [ollama, setOllama] = useState<OllamaStatus>("off");
  const [ollamaIssue, setOllamaIssue] = useState<string>();
  const running = useRef<AbortController | null>(null);
  const checking = useRef<AbortController | null>(null);

  useEffect(() => () => {
    running.current?.abort();
    checking.current?.abort();
  }, []);

  function cancel() {
    if (!running.current) return;
    running.current.abort();
    running.current = null;
    setPhase(undefined);
    setDownload(undefined);
    setCancelled(true);
  }

  function reset() {
    cancel();
    setAnalysis(undefined);
    setReview(undefined);
    setIssue(undefined);
    setCancelled(false);
    setOfferHadNavigation(false);
  }

  async function toggleOllama(enable: boolean) {
    checking.current?.abort();
    setOllamaIssue(undefined);
    if (!enable) {
      checking.current = null;
      setOllama("off");
      return;
    }
    const controller = new AbortController();
    checking.current = controller;
    setOllama("checking");
    try {
      await checkBrowserOllama(controller.signal);
      if (!controller.signal.aborted) setOllama("ready");
    } catch (error) {
      if (!controller.signal.aborted) {
        setOllama("failed");
        setOllamaIssue(connectionMessage((error as { code?: string } | null)?.code));
      }
    } finally {
      if (checking.current === controller) checking.current = null;
    }
  }

  async function calculate(cvText: string, offerText: string) {
    reset();
    const controller = new AbortController();
    const { signal } = controller;
    running.current = controller;
    setPhase("analysis");
    let unsubscribe: (() => void) | undefined;
    try {
      const match = await analyzeInBrowser({ cvText, offerText }, signal);
      signal.throwIfAborted();
      setAnalysis(match.analysis);
      setOfferHadNavigation(match.offerHadNavigation);
      let generative;
      if (ollama === "ready") {
        try {
          generative = createBrowserOllamaModel();
        } catch {
          setOllamaIssue(connectionMessage());
          setOllama("failed");
        }
      }
      unsubscribe = subscribeEmbeddingDownload((loaded, total) => {
        if (!signal.aborted) setDownload({ loaded, total });
      });
      const result = await runLocalAtsReview({ analysis: match.analysis, cvText }, {
        signal,
        generative,
        timeoutMs: 120_000,
        onProgress(progress) {
          if (signal.aborted) return;
          if (progress.phase === "reviewing") {
            setDownload(undefined);
            setPhase(progress.kind === "embedding" ? "semantic" : "advanced");
          } else {
            setReview(progress.review);
          }
        },
      });
      if (!signal.aborted) setReview(result);
    } catch {
      if (!signal.aborted) {
        setIssue("No se pudo completar el análisis. Revisa los textos y vuelve a intentarlo.");
      }
    } finally {
      unsubscribe?.();
      if (running.current === controller) {
        running.current = null;
        setPhase(undefined);
        setDownload(undefined);
      }
    }
  }

  return {
    analysis, review, phase, issue, download, cancelled, offerHadNavigation,
    ollama, ollamaIssue, toggleOllama, calculate, cancel, reset,
  };
}
