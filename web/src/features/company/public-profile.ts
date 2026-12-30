import "server-only";

import { unstable_cache } from "next/cache";

import { compactName, shortName } from "./name";
import { pickCompany, readFacts, type CompanyFacts, type Entity } from "./wikidata";

export type PublicProfile = CompanyFacts & {
  headquarters: string | null;
  industry: string | null;
  /** Introducción de Wikipedia, con licencia CC BY-SA: se muestra con su enlace. */
  article: { text: string; url: string } | null;
};

const WIKIDATA_API = process.env.WIKIDATA_API_URL ?? "https://www.wikidata.org/w/api.php";
const REFRESH_SECONDS = 7 * 24 * 3_600;
const TIMEOUT_MS = 4_000;
const MAX_ARTICLE = 600;
// Wikimedia pide identificar a quien consulta.
const HEADERS = { "User-Agent": "JobRadar/1.0 (https://github.com/jorgearcenic7/job-radar)" };

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: HEADERS,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`respuesta ${response.status}`);
  return response.json();
}

const wikidata = <T>(params: Record<string, string>) =>
  getJson<T>(`${WIKIDATA_API}?${new URLSearchParams({ ...params, format: "json", formatversion: "2" })}`);

async function getEntities(ids: string[], props: string): Promise<Record<string, Entity>> {
  if (ids.length === 0) return {};
  const { entities } = await wikidata<{ entities?: Record<string, Entity> }>({
    action: "wbgetentities",
    ids: ids.join("|"),
    props,
    languages: "es|en",
    sitefilter: "eswiki|enwiki",
  });
  return entities ?? {};
}

async function getArticle({ language, title }: NonNullable<CompanyFacts["wikipedia"]>) {
  const page = await getJson<{
    extract?: string;
    content_urls?: { desktop?: { page?: string } };
  }>(`https://${language}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
  const url = page.content_urls?.desktop?.page;
  if (!page.extract || !url) return null;
  const end = page.extract.length > MAX_ARTICLE ? page.extract.lastIndexOf(". ", MAX_ARTICLE) + 1 : 0;
  return { text: end > 0 ? page.extract.slice(0, end) : page.extract, url };
}

/** Se guarda el resultado y no las respuestas, que pueden ocupar varios megas. */
const findProfile = unstable_cache(
  async (company: string): Promise<PublicProfile | null> => {
    const { search = [] } = await wikidata<{ search?: { id: string }[] }>({
      action: "wbsearchentities",
      search: shortName(company),
      language: "en",
      type: "item",
      limit: "8",
    });
    const found = await getEntities(
      search.map(({ id }) => id),
      "labels|aliases|descriptions|claims|sitelinks",
    );
    const entity = pickCompany(Object.values(found), company);
    if (!entity) return null;

    const facts = readFacts(entity);
    const related = [facts.headquartersId, facts.industryId].filter((id) => id !== null);
    const [names, article] = await Promise.all([
      getEntities(related, "labels"),
      facts.wikipedia ? getArticle(facts.wikipedia).catch(() => null) : null,
    ]);
    const labelOf = (id: string | null) => {
      const labels = id ? names[id]?.labels : undefined;
      return labels?.es?.value ?? labels?.en?.value ?? null;
    };
    return {
      ...facts,
      headquarters: labelOf(facts.headquartersId),
      industry: labelOf(facts.industryId),
      article,
    };
  },
  ["company-profile"],
  { revalidate: REFRESH_SECONDS },
);

/** Null si no se reconoce la empresa o Wikidata no responde: es un complemento. */
export async function getPublicProfile(company: string): Promise<PublicProfile | null> {
  if (!compactName(company)) return null;
  try {
    return await findProfile(company);
  } catch (error) {
    // Un fallo no se guarda: la siguiente visita vuelve a preguntar.
    console.warn("company_profile_unavailable", { reason: error instanceof Error ? error.message : "desconocido" });
    return null;
  }
}
