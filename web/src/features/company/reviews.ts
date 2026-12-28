import { shortName } from "./name.ts";

const webSearch = (query: string) =>
  `https://www.google.com/search?${new URLSearchParams({ q: query })}`;

/**
 * Las opiniones son de cada web y no se pueden copiar: se enlaza la búsqueda
 * de la empresa en vez de adivinar la dirección de su ficha.
 */
export function reviewLinks(company: string): { name: string; url: string }[] {
  const name = shortName(company).replaceAll('"', "");
  return [
    { name: "Glassdoor", url: webSearch(`"${name}" opiniones empleados site:glassdoor.es`) },
    { name: "Indeed", url: webSearch(`"${name}" opiniones empleados site:es.indeed.com/cmp`) },
    { name: "LinkedIn", url: `https://www.linkedin.com/search/results/companies/?${new URLSearchParams({ keywords: name })}` },
  ];
}
