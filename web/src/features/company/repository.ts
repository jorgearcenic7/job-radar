import "server-only";

import { unstable_cache } from "next/cache";

import { db } from "@/lib/db";

import { readCompanySections } from "./offer-sections";

export type CompanyOffer = {
  source: string;
  job: string;
  title: string;
  locations: string[];
  minYears: number | null;
};

export type PublishedSalary = { title: string; salary: string; location: string | null; active: boolean };

export type CompanyOffers = {
  openings: number;
  offers: CompanyOffer[];
  salaries: PublishedSalary[];
  about: string | null;
  benefits: string[];
};

const MAX_LISTED = 8;
const MAX_SALARIES = 10;
const MAX_DESCRIPTIONS = 40;
const REFRESH_SECONDS = 3_600;

/** Lo que cuentan sus ofertas, también las cerradas. Null si nunca ha tenido ninguna. */
export const getCompanyOffers = unstable_cache(
  async (company: string): Promise<CompanyOffers | null> => {
    const [offers, salaries, descriptions] = await Promise.all([
      db.query<CompanyOffer & { openings: number }>(
        `WITH roles AS (
          SELECT DISTINCT ON (lower(title))
            source,
            source_job_id AS job,
            title,
            ARRAY_REMOVE(ARRAY_AGG(location) OVER same_role, NULL) AS locations,
            -- Por JSON: hasta aplicar la migración 007 estas columnas no existen.
            (to_jsonb(jobs) ->> 'min_years')::int AS "minYears",
            BOOL_OR(COALESCE(to_jsonb(jobs) -> 'zones', '[]') <> '[]')
              OVER same_role AS reachable,
            first_seen_at
          FROM jobs
          WHERE company = $1 AND active
          WINDOW same_role AS (PARTITION BY lower(title))
          ORDER BY lower(title), first_seen_at DESC, source_job_id
        )
        SELECT source, job, title, locations, "minYears", COUNT(*) OVER ()::int AS openings
        FROM roles
        ORDER BY reachable DESC, first_seen_at DESC, title
        LIMIT $2`,
        [company, MAX_LISTED],
      ),
      db.query<PublishedSalary>(
        `SELECT title, salary, location, active
        FROM (
          SELECT DISTINCT ON (lower(title), salary_text)
            title, salary_text AS salary, location, active, last_seen_at
          FROM jobs
          WHERE company = $1 AND salary_text <> ''
          ORDER BY lower(title), salary_text, active DESC, last_seen_at DESC
        ) AS published
        ORDER BY active DESC, last_seen_at DESC, title
        LIMIT $2`,
        [company, MAX_SALARIES],
      ),
      db.query<{ description: string }>(
        `SELECT description
        FROM jobs
        WHERE company = $1 AND description <> ''
        ORDER BY active DESC, last_seen_at DESC, source_job_id
        LIMIT $2`,
        [company, MAX_DESCRIPTIONS],
      ),
    ]);
    if (offers.rows.length === 0 && descriptions.rows.length === 0) return null;

    return {
      openings: offers.rows[0]?.openings ?? 0,
      offers: offers.rows.map(({ source, job, title, locations, minYears }) => ({
        source, job, title, locations: [...new Set(locations)], minYears,
      })),
      salaries: salaries.rows,
      ...readCompanySections(company, descriptions.rows.map(({ description }) => description)),
    };
  },
  ["company-offers"],
  { revalidate: REFRESH_SECONDS },
);
