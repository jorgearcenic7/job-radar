import { ZONES, isZone } from "../../../lib/job-facets.ts";

/** Una ingesta tarda minutos: esperar evita repartirla en dos avisos. */
export const SETTLING_MINUTES = 30;
const MAX_LOOKBACK_DAYS = 14;
const MAX_LISTED = 25;
const DAY = 24 * 60 * 60 * 1000;

export type DigestOffer = {
  company: string;
  title: string;
  zones: string[];
  salary: string | null;
  url: string;
};

/** Periodo que cubre el aviso. Null si `since` no es una fecha válida. */
export function digestWindow(since: string | null, now: Date): { since: Date; until: Date } | null {
  const asked = Date.parse(since ?? "");
  if (Number.isNaN(asked)) return null;
  const until = now.getTime() - SETTLING_MINUTES * 60 * 1000;
  const oldest = until - MAX_LOOKBACK_DAYS * DAY;
  return { since: new Date(Math.min(Math.max(asked, oldest), until)), until: new Date(until) };
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** Correo listo para enviar; el script de Gmail solo lo entrega. */
export function renderDigest(
  offers: DigestOffer[],
  panelUrl: string,
): { subject: string; text: string; html: string } | null {
  if (offers.length === 0) return null;

  const [first] = offers;
  const subject = offers.length === 1
    ? `Oferta nueva: ${first.title} en ${first.company}`
    : `${offers.length} ofertas nuevas para ti`;
  const listed = offers.slice(0, MAX_LISTED).map((offer) => ({
    ...offer,
    details: [
      offer.company,
      ...offer.zones.filter(isZone).map((zone) => ZONES[zone]),
      ...(offer.salary ? [offer.salary] : []),
    ].join(", "),
  }));
  const rest = offers.length - listed.length;
  const more = rest > 0 ? `Y ${rest} más en tu panel` : "Ver todas en tu panel";

  return {
    subject: subject.replace(/\s+/g, " "),
    text: [
      ...listed.map(({ title, details, url }) => `${title}\n${details}\n${url}`),
      `${more}: ${panelUrl}`,
    ].join("\n\n"),
    html: [
      '<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#0f172a;max-width:600px">',
      ...listed.map(({ title, details, url }) =>
        `<p style="margin:0 0 16px"><a href="${escapeHtml(url)}" style="color:#1d4ed8;font-weight:600">${escapeHtml(title)}</a><br>${escapeHtml(details)}</p>`),
      `<p style="margin:24px 0 0"><a href="${escapeHtml(panelUrl)}" style="color:#1d4ed8">${more}</a></p>`,
      "</div>",
    ].join(""),
  };
}
