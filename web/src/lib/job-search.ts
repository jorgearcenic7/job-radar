import {
  isRoleFamily,
  isZone,
  REACHABLE_YEARS,
  type RoleFamily,
  type Zone,
} from "./job-facets.ts";

export const DEFAULT_COUNTRY = "Spain";
export const PAGE_SIZE = 20;

const MAX_FILTER_LENGTH = 120;
const MAX_PAGE = 500;
const ZONE_PREFIX = "zone:";

type SearchParamValue = string | string[] | undefined;
type SearchParams = Record<string, SearchParamValue>;

export type JobFilters = {
  q: string;
  company: string;
  /** País de la oferta; vacío si se buscan todos o si se elige una zona. */
  country: string;
  zone: Zone | "";
  family: RoleFamily | "";
  /** Solo puestos no senior que piden hasta REACHABLE_YEARS años. */
  reachable: boolean;
  selected: boolean;
};

function boundedParam(value: SearchParamValue, fallback = ""): string {
  return typeof value === "string"
    ? value.trim().slice(0, MAX_FILTER_LENGTH)
    : fallback;
}

export function parseFilters(params: SearchParams): JobFilters {
  // Un único desplegable elige zona o país: "zone:madrid" o "Spain".
  const place = boundedParam(params.country, DEFAULT_COUNTRY);
  const zone = place.startsWith(ZONE_PREFIX)
    ? place.slice(ZONE_PREFIX.length)
    : null;
  const family = boundedParam(params.family);

  return {
    q: boundedParam(params.q),
    company: boundedParam(params.company),
    country: zone === null ? place : "",
    zone: zone !== null && isZone(zone) ? zone : "",
    family: isRoleFamily(family) ? family : "",
    reachable: params.reachable === "1",
    selected: params.selected === "1",
  };
}

export function placeValue({ zone, country }: JobFilters): string {
  return zone ? `${ZONE_PREFIX}${zone}` : country;
}

export function parsePage(value: SearchParamValue): number {
  const requestedPage =
    typeof value === "string" ? Number.parseInt(value, 10) : 1;

  return Number.isFinite(requestedPage) && requestedPage > 0
    ? Math.min(requestedPage, MAX_PAGE)
    : 1;
}

export function hasActiveFilters(filters: JobFilters): boolean {
  return Boolean(
    filters.q ||
      filters.company ||
      placeValue(filters) !== DEFAULT_COUNTRY ||
      filters.family ||
      filters.reachable ||
      filters.selected,
  );
}

export function jobSearchHref(filters: JobFilters, page: number): string {
  const query = new URLSearchParams();

  if (filters.q) query.set("q", filters.q);
  if (filters.company) query.set("company", filters.company);
  // El lugar se envía siempre, incluso vacío: sin el parámetro se aplicaría
  // DEFAULT_COUNTRY en lugar de "Todos los países".
  query.set("country", placeValue(filters));
  if (filters.family) query.set("family", filters.family);
  if (filters.reachable) query.set("reachable", "1");
  if (filters.selected) query.set("selected", "1");
  if (page > 1) query.set("page", String(page));

  return `/?${query}`;
}

export type SqlCondition = { sql: string; params: unknown[] };

/**
 * Condición SQL de los filtros, con parámetros numerados desde `firstParam`.
 * Solo añade los filtros activos. `withFacets` es false mientras la migración
 * 007 no se ha aplicado: sus columnas aún no existen.
 */
export function jobFilterCondition(
  filters: JobFilters,
  { firstParam, withFacets }: { firstParam: number; withFacets: boolean },
): SqlCondition {
  const params: unknown[] = [];
  const conditions = ["TRUE"];
  const add = (condition: (placeholder: string) => string, value: unknown) => {
    conditions.push(condition(`$${firstParam + params.length}`));
    params.push(value);
  };

  if (filters.q) {
    add((p) => `strpos(lower(title), lower(${p}::text)) > 0`, filters.q);
  }
  if (filters.company) add((p) => `company = ${p}`, filters.company);
  if (filters.country) add((p) => `${p} = ANY(countries)`, filters.country);
  if (filters.selected) conditions.push("selected");

  if (withFacets) {
    if (filters.zone) add((p) => `${p} = ANY(zones)`, filters.zone);
    if (filters.family) add((p) => `role_family = ${p}`, filters.family);
    if (filters.reachable) {
      add(
        (p) =>
          `level IS DISTINCT FROM 'senior' AND COALESCE(min_years, 0) <= ${p}`,
        REACHABLE_YEARS,
      );
    }
  }

  return { sql: conditions.join("\n  AND "), params };
}
