/*
Formularios de solicitud que se pueden mostrar dentro de Job Radar.

Casi todas las webs de empleo prohíben que otra página las incruste. Greenhouse
ofrece una versión pensada para ello, así que solo se incrusta la suya; el resto
se abre aparte. Job Radar no puede leer ni rellenar el contenido del marco: es
de otro origen, y la persona siempre revisa y envía.
*/
const GREENHOUSE_HOSTS = {
  "job-boards.greenhouse.io": "https://job-boards.greenhouse.io",
  "boards.greenhouse.io": "https://job-boards.greenhouse.io",
  "job-boards.eu.greenhouse.io": "https://job-boards.eu.greenhouse.io",
} as const;

export const embeddableFormOrigins = [...new Set(Object.values(GREENHOUSE_HOSTS))];

const GREENHOUSE_JOB = /^\/([\w-]+)\/jobs\/(\d+)\/?$/;

export function embeddedFormUrl(offerUrl: string): string | null {
  if (!URL.canParse(offerUrl)) return null;
  const { protocol, hostname, pathname } = new URL(offerUrl);
  if (protocol !== "https:" || !Object.hasOwn(GREENHOUSE_HOSTS, hostname)) return null;

  const match = GREENHOUSE_JOB.exec(pathname);
  if (!match) return null;
  const origin = GREENHOUSE_HOSTS[hostname as keyof typeof GREENHOUSE_HOSTS];
  const [, board, token] = match;
  return `${origin}/embed/job_app?${new URLSearchParams({ for: board, token })}`;
}

export function panelOfferHref(source: string, job: string): string {
  return `/panel/oferta?${new URLSearchParams({ source, job })}`;
}
