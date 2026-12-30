/*
Orden de las ofertas para un perfil. Es puro: recibe los datos ya leídos y, si
el modelo local está disponible, la similitud entre títulos.

Las reglas deciden qué oferta es de lo que se busca; la IA solo propone otras
aparte y ordena, nunca descarta. Así un modelo que falla o no carga no esconde
nada (mismo criterio que el ADR 0003).
*/
import { mentions, words } from "../words.ts";

export type Candidate = {
  source: string;
  job: string;
  company: string;
  title: string;
  locations: string[];
  zones: string[];
  family: string | null;
  minYears: number | null;
  salary: string | null;
  isNew: boolean;
};

export type OfferName = { company: string; title: string };

export type Fit = {
  /** Porcentaje del motor ATS; null si la oferta no permite calcularlo. */
  percentage: number | null;
  representative: boolean;
  /** Requisitos con respaldo en el CV y sin él, para explicar el porcentaje. */
  supported: string[];
  missing: string[];
  /** Conocimientos e idiomas sin respaldo en el CV, completos y sin repetir. */
  gaps: string[];
};

export type Targets = { titles: string[]; families: string[] };

export const candidateKey = ({ source, job }: Pick<Candidate, "source" | "job">) =>
  JSON.stringify([source, job]);

/** La misma vacante publicada en varias ciudades cuenta como una. */
export const offerIdentity = ({ company, title }: OfferName) =>
  JSON.stringify([company, title].map((text) => text.trim().toLowerCase()));

/** El título contiene todas las palabras de algún puesto buscado. */
export function matchesTargets(
  { title, family }: Pick<Candidate, "title" | "family">,
  targets: Targets,
): boolean {
  if (family !== null && targets.families.includes(family)) return true;
  const titleWords = new Set(words(title));
  return targets.titles.some((target) => {
    const targetWords = words(target);
    return targetWords.length > 0 && targetWords.every((word) => titleWords.has(word));
  });
}

/**
 * La empresa, el título o la ubicación contienen alguna expresión descartada.
 * Compara palabras completas y seguidas: «BI» no descarta «Mobile».
 */
export function isExcluded(
  { company, title, location = "" }: OfferName & { location?: string },
  terms: string[],
): boolean {
  const texts = [words(company), words(title), words(location)];
  return terms.some((term) => texts.some((text) => mentions(text, term)));
}

/** Ofertas elegidas por las reglas y el resto, sin perder ninguna. */
export function splitByTargets(candidates: Candidate[], targets: Targets) {
  const matched: Candidate[] = [];
  const others: Candidate[] = [];
  for (const candidate of candidates) {
    (matchesTargets(candidate, targets) ? matched : others).push(candidate);
  }
  return { matched, others };
}

/**
 * Las más cercanas a lo que se busca según el modelo. No usa un umbral: los
 * cosenos de e5 no son una probabilidad y solo sirven para comparar entre sí.
 */
export function closest(
  candidates: Candidate[],
  similarity: ReadonlyMap<string, number>,
  limit: number,
): Candidate[] {
  return candidates
    .filter(({ title }) => similarity.has(title))
    .sort((a, b) => similarity.get(b.title)! - similarity.get(a.title)!)
    .slice(0, limit);
}

/**
 * Primero las ofertas con un porcentaje fiable, de mayor a menor; después las
 * que tienen pocos requisitos reconocidos y las que aún no se han comparado.
 */
export function orderByFit(
  candidates: Candidate[],
  fits: ReadonlyMap<string, Fit | null>,
): Candidate[] {
  const score = (candidate: Candidate) => {
    const fit = fits.get(candidateKey(candidate));
    if (fit?.percentage == null) return -1;
    return fit.representative ? 1_000 + fit.percentage : fit.percentage;
  };
  return [...candidates].sort(
    (a, b) => score(b) - score(a) || Number(b.isNew) - Number(a.isNew),
  );
}
