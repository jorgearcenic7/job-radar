import { safeExternalUrl } from "../../lib/urls.ts";
import { compactName } from "./name.ts";

/*
Datos públicos de una empresa en Wikidata. Puro: recibe el JSON de su API.
Ante la duda no se elige ninguna: es peor describir otra empresa que no decir nada.
*/

type Snak = { datavalue?: { value: unknown } };
type Claim = { rank?: string; mainsnak: Snak; qualifiers?: Record<string, Snak[]> };
type Text = { value: string };

export type Entity = {
  id: string;
  labels?: Record<string, Text>;
  aliases?: Record<string, Text[]>;
  descriptions?: Record<string, Text>;
  claims?: Record<string, Claim[]>;
  sitelinks?: Record<string, { title: string }>;
};

export type CompanyFacts = {
  id: string;
  summary: string | null;
  employees: { count: number; year: number | null } | null;
  founded: number | null;
  website: string | null;
  /** Entidades cuyo nombre hay que pedir aparte. */
  headquartersId: string | null;
  industryId: string | null;
  wikipedia: { language: "es" | "en"; title: string } | null;
};

const EMPLOYEES = "P1128";
const FOUNDED = "P571";
const HEADQUARTERS = "P159";
const INDUSTRY = "P452";
const WEBSITE = "P856";
const POINT_IN_TIME = "P585";

const claimsOf = (entity: Entity, property: string) =>
  (entity.claims?.[property] ?? []).filter(({ rank }) => rank !== "deprecated");

const preferred = (claims: Claim[]) => claims.find(({ rank }) => rank === "preferred") ?? claims[0];

function yearOf(snak: Snak | undefined): number | null {
  const time = (snak?.datavalue?.value as { time?: string } | undefined)?.time;
  const year = Number(/^\+(\d{4})/.exec(time ?? "")?.[1]);
  return year || null;
}

const entityId = (claim: Claim | undefined) =>
  (claim?.mainsnak.datavalue?.value as { id?: string } | undefined)?.id ?? null;

function websiteOf(entity: Entity): string | null {
  const value = preferred(claimsOf(entity, WEBSITE))?.mainsnak.datavalue?.value;
  return typeof value === "string" ? safeExternalUrl(value.replace(/^http:/, "https:")) : null;
}

/** El dato más reciente: Wikidata conserva los de años anteriores. */
function employeesOf(entity: Entity): CompanyFacts["employees"] {
  return claimsOf(entity, EMPLOYEES)
    .flatMap(({ mainsnak, qualifiers }) => {
      const count = Number((mainsnak.datavalue?.value as { amount?: string } | undefined)?.amount);
      return count > 0 ? [{ count, year: yearOf(qualifiers?.[POINT_IN_TIME]?.[0]) }] : [];
    })
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0))[0] ?? null;
}

function isNamed(entity: Entity, name: string): boolean {
  const names = [
    ...Object.values(entity.labels ?? {}),
    ...Object.values(entity.aliases ?? {}).flat(),
  ];
  return names.some(({ value }) => compactName(value) === name);
}

/** Se llama igual y su web lleva el nombre, o es la única con ese nombre y plantilla. */
export function pickCompany(entities: Entity[], company: string): Entity | null {
  const name = compactName(company);
  const named = entities.filter((entity) => name && isNamed(entity, name));
  const only = (found: Entity[]) => (found.length === 1 ? found[0] : null);

  const withWebsite = named.filter((entity) => {
    const website = websiteOf(entity);
    return website && compactName(new URL(website).hostname).includes(name);
  });
  if (withWebsite.length > 0) return only(withWebsite);
  return only(named.filter((entity) => employeesOf(entity)));
}

export function readFacts(entity: Entity): CompanyFacts {
  const { descriptions, sitelinks } = entity;
  const language = sitelinks?.eswiki ? "es" : sitelinks?.enwiki ? "en" : null;
  return {
    id: entity.id,
    summary: descriptions?.es?.value ?? descriptions?.en?.value ?? null,
    employees: employeesOf(entity),
    founded: yearOf(preferred(claimsOf(entity, FOUNDED))?.mainsnak),
    website: websiteOf(entity),
    headquartersId: entityId(preferred(claimsOf(entity, HEADQUARTERS))),
    industryId: entityId(preferred(claimsOf(entity, INDUSTRY))),
    wikipedia: language && { language, title: sitelinks![`${language}wiki`].title },
  };
}
