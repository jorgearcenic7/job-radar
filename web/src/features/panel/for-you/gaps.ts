import { candidateKey, type Candidate, type Fit } from "./ranking.ts";

export type Gap = { label: string; offers: number };

const MIN_OFFERS = 2;
const MAX_GAPS = 8;

/**
 * Lo que más piden las ofertas y no aparece en el CV. Cuenta ofertas, no
 * menciones, y omite lo que solo pide una: no dice nada del conjunto.
 */
export function commonGaps(
  candidates: Candidate[],
  fits: ReadonlyMap<string, Fit | null>,
): { compared: number; gaps: Gap[] } {
  const offers = new Map<string, number>();
  let compared = 0;
  for (const candidate of candidates) {
    const fit = fits.get(candidateKey(candidate));
    if (fit?.percentage == null) continue;
    compared += 1;
    for (const label of fit.gaps) offers.set(label, (offers.get(label) ?? 0) + 1);
  }
  const gaps = [...offers]
    .map(([label, count]) => ({ label, offers: count }))
    .filter((gap) => gap.offers >= MIN_OFFERS)
    .sort((a, b) => b.offers - a.offers || a.label.localeCompare(b.label, "es"))
    .slice(0, MAX_GAPS);
  return { compared, gaps };
}
