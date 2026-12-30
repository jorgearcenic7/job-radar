const NOTE = /\s*[([].*$/;
const LEGAL_FORM = /[\s,]+(?:s\.?l\.?u?|s\.?a\.?u?|inc|llc|ltd|plc|gmbh|ag|se|b\.?v|n\.?v|corp|corporation|limited)\.?$/i;

/** «Faro Pagos, S.L.» y «Faro Pagos (antes Luz)» son «Faro Pagos». */
export const shortName = (name: string): string =>
  name.trim().replace(NOTE, "").replace(LEGAL_FORM, "").trim();

/** Solo letras y cifras, para comparar un nombre con otro o con un dominio. */
export const compactName = (name: string): string =>
  shortName(name).toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "");

export const companyHref = (name: string): string =>
  `/empresa?${new URLSearchParams({ nombre: name })}`;

export function readCompanyName(value: string | string[] | undefined): string | null {
  const name = typeof value === "string" ? value.trim() : "";
  return name && name.length <= 200 && !name.includes("\0") ? name : null;
}
