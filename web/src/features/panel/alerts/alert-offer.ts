import type { OfferName } from "../for-you/ranking.ts";
import { isExcluded, matchesTargets, offerIdentity, type Targets } from "../for-you/ranking.ts";

export type AlertOffer = {
  id: string;
  company: string;
  title: string;
  location: string;
  /** Fecha ISO del correo. */
  receivedAt: string;
};

export const MAX_OFFERS = 100;
const MAX_FIELD = 200;
// Mismo criterio que `_SENIOR` en job_radar/matching/facets.py.
const SENIOR = /\b(?:senior|sénior|sr|staff|principal|lead|leader|head|manager|director|architect|expert|vp|chief|cto|iv|v|vi)\b/iu;
/** «Hola, Marta:» o «…a partir de tu alerta de «Data»»; solo en la primera oferta. */
const GREETING = /:$|\balert(?:a|as|s)?\b/i;

/** Enlace sin las claves del correo, que abren la sesión de quien lo recibe. */
export const linkedinUrl = (id: string) => `https://www.linkedin.com/jobs/view/${id}/`;

/** Las tres primeras líneas de cada oferta son puesto, empresa y ubicación. */
function readOffer(text: string): Pick<AlertOffer, "company" | "title" | "location"> | null {
  const lines = text
    .replaceAll("\0", "")
    .split("\n")
    .map((line) => line.trim().slice(0, MAX_FIELD))
    .filter(Boolean);
  const start = lines.findIndex((line) => !GREETING.test(line));
  const [title, company, location] = start < 0 ? [] : lines.slice(start);
  return title && company && location ? { title, company, location } : null;
}

/** Valida el envío de Apps Script. Null si no tiene la forma esperada. */
export function parseAlerts(payload: unknown): AlertOffer[] | null {
  const offers = (payload as { offers?: unknown } | null)?.offers;
  if (!Array.isArray(offers) || offers.length > MAX_OFFERS) return null;

  const result: AlertOffer[] = [];
  for (const offer of offers) {
    if (typeof offer !== "object" || offer === null) return null;
    const { id, date, text } = offer as Record<string, unknown>;
    if (
      typeof id !== "string" || !/^\d{1,20}$/.test(id) ||
      typeof date !== "string" || Number.isNaN(Date.parse(date)) ||
      typeof text !== "string"
    ) return null;
    const read = readOffer(text);
    if (read) result.push({ id, ...read, receivedAt: new Date(date).toISOString() });
  }
  return result;
}

/**
 * Quita las repetidas, las sénior, las descartadas y las que ya están en el
 * radar, que además trae la descripción. Primero las de los puestos buscados.
 */
export function chooseAlerts(
  offers: AlertOffer[],
  { seen, excludedTerms, targets }: { seen: OfferName[]; excludedTerms: string[]; targets: Targets },
): AlertOffer[] {
  const known = new Set(seen.map(offerIdentity));
  const chosen = offers.filter((offer) => {
    const identity = offerIdentity(offer);
    if (known.has(identity) || SENIOR.test(offer.title) || isExcluded(offer, excludedTerms)) return false;
    known.add(identity);
    return true;
  });
  const wanted = (offer: AlertOffer) => matchesTargets({ title: offer.title, family: null }, targets);
  return chosen.sort(
    (a, b) => Number(wanted(b)) - Number(wanted(a)) || b.receivedAt.localeCompare(a.receivedAt),
  );
}
