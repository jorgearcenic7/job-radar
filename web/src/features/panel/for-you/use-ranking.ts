"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  defaultBrowserEmbeddings,
  isEmbeddingModelReady,
} from "@/features/ats/review/semantic/browser-embedding-model";

import type { StoredCv } from "../cv/cv-library";
import { loadCv } from "../cv/cv-store";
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
import { titleSimilarity } from "./title-similarity";

const MAX_COMPARED = 40;
const MAX_SUGGESTED = 10;

type Fits = ReadonlyMap<string, Fit | null>;

// Mientras la pestaña siga abierta, volver a «Para ti» no repite el cálculo.
let lastFits: { cv: string; fits: Fits } | undefined;
const cvVersion = (userId: string, { savedAt }: StoredCv) => `${userId}:${savedAt}`;

export type AiState = "idle" | "loading" | "ready" | "unavailable";

export function useRanking(userId: string, candidates: Candidate[], targets: Targets) {
  const [cv, setCv] = useState<StoredCv | null | undefined>();
  const [fits, setFits] = useState<Fits>(new Map());
  const [failed, setFailed] = useState(false);
  const [similarity, setSimilarity] = useState<ReadonlyMap<string, number>>(new Map());
  const [ai, setAi] = useState<AiState>("idle");

  const { matched, others } = useMemo(
    () => splitByTargets(candidates, targets),
    [candidates, targets],
  );

  useEffect(() => {
    void loadCv(userId).then((stored) => {
      if (stored && lastFits?.cv === cvVersion(userId, stored)) setFits(lastFits.fits);
      setCv(stored);
    });
  }, [userId]);

  // Al ocultar una oferta entra otra: solo se compara lo que aún no se ha visto.
  const pending = useMemo(
    () => matched.slice(0, MAX_COMPARED).filter((offer) => !fits.has(candidateKey(offer))),
    [matched, fits],
  );

  useEffect(() => {
    if (!cv || pending.length === 0) return;
    const controller = new AbortController();
    let worker: Worker | undefined;
    const fail = () => {
      if (!controller.signal.aborted) setFailed(true);
    };

    const version = cvVersion(userId, cv);

    async function compare(cvText: string) {
      setFailed(false);
      const response = await fetch("/panel/ofertas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pending.map(({ source, job }) => ({ source, job }))),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("offers-unavailable");
      const offers: { source: string; job: string; description: string }[] =
        await response.json();
      if (controller.signal.aborted) return;

      worker = new Worker(new URL("./fit-worker.ts", import.meta.url), { type: "module" });
      worker.onerror = fail;
      // Las que no se pueden comparar quedan anotadas para no pedirlas otra vez.
      const results = new Map<string, Fit | null>(
        pending.map((offer) => [candidateKey(offer), null]),
      );
      worker.onmessage = ({ data }: MessageEvent<FitResponse>) => {
        // Todos a la vez: que la lista no se reordene mientras se lee.
        if ("done" in data) {
          const all = new Map([...fits, ...results]);
          lastFits = { cv: version, fits: all };
          setFits(all);
        } else results.set(data.key, data.fit);
      };
      worker.postMessage({
        cvText,
        offers: offers.map((offer) => ({
          key: candidateKey(offer),
          description: offer.description,
        })),
      } satisfies FitRequest);
    }

    compare(cv.text).catch(fail);
    return () => {
      controller.abort();
      worker?.terminate();
    };
  }, [cv, fits, pending, userId]);

  /** Aún no hay orden que enseñar: mejor esperar que mover la lista después. */
  const settling =
    !failed && fits.size === 0 && (cv === undefined || (cv !== null && pending.length > 0));
  const canSuggest = others.length > 0 && targets.titles.length > 0;

  const findSimilar = useCallback(
    async (signal: AbortSignal) => {
      const model = defaultBrowserEmbeddings();
      if (!model) throw new Error("semantic-model-unavailable");
      return titleSimilarity(model, others.map(({ title }) => title), targets.titles, signal);
    },
    [others, targets],
  );

  // La primera vez lo pide la persona, porque descarga el modelo. Si ya lo
  // tiene, se buscan solas; si algo falla, queda el botón.
  useEffect(() => {
    if (!canSuggest || settling) return;
    const controller = new AbortController();
    void isEmbeddingModelReady()
      .then((ready) => (ready ? findSimilar(controller.signal) : null))
      .then((found) => {
        if (!found || controller.signal.aborted) return;
        setSimilarity(found);
        setAi("ready");
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [canSuggest, findSimilar, settling]);

  async function suggest() {
    setAi("loading");
    try {
      setSimilarity(await findSimilar(new AbortController().signal));
      setAi("ready");
    } catch {
      setAi("unavailable");
    }
  }

  return {
    cv,
    settling,
    failed,
    fits,
    ranked: useMemo(() => orderByFit(matched, fits), [matched, fits]),
    suggested: useMemo(
      () => closest(others, similarity, MAX_SUGGESTED),
      [others, similarity],
    ),
    canSuggest,
    ai,
    suggest,
  };
}
