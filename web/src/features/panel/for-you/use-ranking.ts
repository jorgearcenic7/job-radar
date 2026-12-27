"use client";

import { useEffect, useMemo, useState } from "react";

import { cosine } from "@/features/ats/cv-match/domain/semantic-candidates";
import { defaultBrowserEmbeddings } from "@/features/ats/review/semantic/browser-embedding-model";

import { loadCv, type StoredCv } from "../cv/cv-store";
import type { FitRequest, FitResponse } from "./fit-worker";
import {
  candidateKey,
  closest,
  orderByFit,
  splitByTargets,
  type Candidate,
  type Fit,
  type Targets,
} from "./ranking";

const MAX_COMPARED = 40;
const MAX_SUGGESTED = 10;
const EMBEDDING_BATCH = 16;

export type AiState = "idle" | "loading" | "ready" | "unavailable";

/** Similitud de cada título con el puesto buscado más parecido. */
async function titleSimilarity(
  titles: string[],
  targets: string[],
  signal: AbortSignal,
): Promise<Map<string, number>> {
  const model = defaultBrowserEmbeddings();
  if (!model) throw new Error("semantic-model-unavailable");

  const wanted = await model.embedQueries(targets);
  const result = new Map<string, number>();
  for (let start = 0; start < titles.length; start += EMBEDDING_BATCH) {
    signal.throwIfAborted();
    const batch = titles.slice(start, start + EMBEDDING_BATCH);
    const { vectors, dimensions } = await model.embedPassages(batch);
    batch.forEach((title, index) => {
      const similarities = targets.map((_, target) =>
        cosine(vectors, index, wanted.vectors, target, dimensions),
      );
      result.set(title, Math.max(...similarities));
    });
  }
  return result;
}

export function useRanking(userId: string, candidates: Candidate[], targets: Targets) {
  const [cv, setCv] = useState<StoredCv | null | undefined>();
  const [fits, setFits] = useState<ReadonlyMap<string, Fit>>(new Map());
  const [comparing, setComparing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [similarity, setSimilarity] = useState<ReadonlyMap<string, number>>(new Map());
  const [ai, setAi] = useState<AiState>("idle");

  const { matched, others } = useMemo(
    () => splitByTargets(candidates, targets),
    [candidates, targets],
  );

  useEffect(() => {
    void loadCv(userId).then(setCv);
  }, [userId]);

  useEffect(() => {
    if (!cv || matched.length === 0) return;
    const controller = new AbortController();
    let worker: Worker | undefined;

    async function compare(cvText: string) {
      setComparing(true);
      setFailed(false);
      const response = await fetch("/panel/ofertas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          matched.slice(0, MAX_COMPARED).map(({ source, job }) => ({ source, job })),
        ),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("offers-unavailable");
      const offers: { source: string; job: string; description: string }[] =
        await response.json();
      if (controller.signal.aborted) return;

      worker = new Worker(new URL("./fit-worker.ts", import.meta.url), { type: "module" });
      worker.onerror = () => {
        setFailed(true);
        setComparing(false);
      };
      const results = new Map<string, Fit>();
      worker.onmessage = ({ data }: MessageEvent<FitResponse>) => {
        if ("done" in data) {
          // Todos a la vez: que la lista no se reordene mientras se lee.
          setFits(results);
          setComparing(false);
        } else if (data.fit) results.set(data.key, data.fit);
      };
      worker.postMessage({
        cvText,
        offers: offers.map((offer) => ({
          key: candidateKey(offer),
          description: offer.description,
        })),
      } satisfies FitRequest);
    }

    compare(cv.text).catch(() => {
      if (controller.signal.aborted) return;
      setFailed(true);
      setComparing(false);
    });
    return () => {
      controller.abort();
      worker?.terminate();
    };
  }, [cv, matched]);

  /** Descarga el modelo la primera vez: solo a petición de la persona. */
  async function suggest() {
    setAi("loading");
    try {
      const titles = [...new Set(others.map(({ title }) => title))];
      setSimilarity(
        await titleSimilarity(titles, targets.titles, new AbortController().signal),
      );
      setAi("ready");
    } catch {
      setAi("unavailable");
    }
  }

  return {
    cv,
    comparing,
    failed,
    fits,
    ranked: useMemo(() => orderByFit(matched, fits), [matched, fits]),
    suggested: useMemo(
      () => closest(others, similarity, MAX_SUGGESTED),
      [others, similarity],
    ),
    canSuggest: others.length > 0 && targets.titles.length > 0,
    ai,
    suggest,
  };
}
