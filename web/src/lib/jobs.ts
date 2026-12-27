import "server-only";

import type { RadarOffer, RadarOfferKey } from "@/features/ats/presentation/radar-offer";
import { db } from "@/lib/db";
import {
  jobFilterCondition,
  PAGE_SIZE,
  type JobFilters,
} from "@/lib/job-search";

// Ofertas sin ver en este tiempo respecto a la última ingesta pertenecen a
// fuentes que fallan: su enlace ya no está verificado. Mantener sincronizado
// con STALE_AFTER_DAYS en job_radar/storage/postgres.py.
const STALE_AFTER_DAYS = 7;
const NEW_JOB_DAYS = 3;

let facetColumnsExist = false;

/**
 * Indica si la migración 007 ya está aplicada. La web se publica al fusionar y
 * la migración es manual: hasta entonces se ocultan los filtros nuevos.
 */
async function hasFacetColumns(): Promise<boolean> {
  if (!facetColumnsExist) {
    const { rows } = await db.query<{ exists: boolean }>(
      `SELECT EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = to_regclass('jobs')
          AND attname = 'facets_version'
          AND NOT attisdropped
      ) AS exists`,
    );
    facetColumnsExist = rows[0].exists;
  }
  return facetColumnsExist;
}

export type Job = {
  source: string;
  source_job_id: string;
  company: string;
  title: string;
  location: string | null;
  url: string;
  salary_text: string | null;
  experience_text: string | null;
  selected: boolean;
  match_status: string | null;
  is_new: boolean;
  /** Vacantes de la misma empresa y título agrupadas en esta ficha. */
  openings: number;
  /** Ubicaciones distintas del grupo, sin repetir. */
  locations: string[];
};

export type JobBoard = {
  secondsSinceUpdate: number | null;
  totalJobs: number;
  selectedJobs: number;
  companies: string[];
  countries: string[];
  /** Fichas, con las vacantes repetidas ya agrupadas. */
  totalResults: number;
  hasFacets: boolean;
  jobs: Job[];
};

/** Lee solo la oferta seleccionada y aplica el mismo límite de vigencia que el radar. */
export async function getRadarOfferForAts({ source, job }: RadarOfferKey): Promise<RadarOffer | null> {
  const { rows } = await db.query<RadarOffer>(
    `SELECT title, company, description
     FROM jobs
     WHERE source = $1 AND source_job_id = $2 AND active = true
       AND last_seen_at >= (
         SELECT MAX(last_seen_at) - make_interval(days => $3)
         FROM jobs WHERE active = true
       )`,
    [source, job, STALE_AFTER_DAYS],
  );
  return rows[0] ?? null;
}

export async function getJobBoard(
  filters: JobFilters,
  offset: number,
): Promise<JobBoard> {
  const freshness = await db.query<{
    cutoff: Date | null;
    seconds_since_update: number | null;
  }>(
    `SELECT
      MAX(last_seen_at) - make_interval(days => $1) AS cutoff,
      EXTRACT(EPOCH FROM CURRENT_TIMESTAMP - MAX(last_seen_at))::int
        AS seconds_since_update
    FROM jobs
    WHERE active = true`,
    [STALE_AFTER_DAYS],
  );
  const hasFacets = await hasFacetColumns();
  const { cutoff, seconds_since_update: secondsSinceUpdate } =
    freshness.rows[0];

  const countCondition = jobFilterCondition(filters, {
    firstParam: 2,
    withFacets: hasFacets,
  });
  const listCondition = jobFilterCondition(filters, {
    firstParam: 5,
    withFacets: hasFacets,
  });

  const [summary, companies, countries, resultCount, results] =
    await Promise.all([
      db.query<{ total: number; selected: number }>(
        `SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE selected)::int AS selected
        FROM jobs
        WHERE active = true
          AND last_seen_at >= $1`,
        [cutoff],
      ),

      db.query<{ company: string }>(
        `SELECT DISTINCT company
        FROM jobs
        WHERE active = true
          AND last_seen_at >= $1
        ORDER BY company`,
        [cutoff],
      ),

      db.query<{ country: string }>(
        `SELECT DISTINCT country
        FROM jobs
        CROSS JOIN LATERAL
          unnest(COALESCE(countries, ARRAY[]::text[])) AS c(country)
        WHERE active = true
          AND last_seen_at >= $1
          AND country <> ''
        ORDER BY country`,
        [cutoff],
      ),

      db.query<{ total: number }>(
        `SELECT COUNT(DISTINCT (company, lower(title)))::int AS total
        FROM jobs
        WHERE active = true
          AND last_seen_at >= $1
          AND ${countCondition.sql}`,
        [cutoff, ...countCondition.params],
      ),

      // Una empresa publica el mismo puesto una vez por ciudad o por vacante:
      // se muestra la más reciente con el resto agrupado.
      db.query<Job>(
        `SELECT
          source,
          source_job_id,
          company,
          title,
          location,
          url,
          salary_text,
          experience_text,
          selected,
          match_status,
          first_seen_at >= CURRENT_TIMESTAMP - make_interval(days => $4)
            AS is_new,
          openings,
          locations
        FROM (
          SELECT
            *,
            (COUNT(*) OVER same_role)::int AS openings,
            ARRAY_REMOVE(ARRAY_AGG(location) OVER same_role, NULL)
              AS locations,
            ROW_NUMBER() OVER (
              PARTITION BY company, lower(title)
              ORDER BY selected DESC, first_seen_at DESC, source_job_id
            ) AS position
          FROM jobs
          WHERE active = true
            AND last_seen_at >= $1
            AND ${listCondition.sql}
          WINDOW same_role AS (PARTITION BY company, lower(title))
        ) AS grouped
        WHERE position = 1
        ORDER BY selected DESC, company, title, source_job_id
        LIMIT $2
        OFFSET $3`,
        [cutoff, PAGE_SIZE, offset, NEW_JOB_DAYS, ...listCondition.params],
      ),
    ]);

  return {
    secondsSinceUpdate,
    totalJobs: summary.rows[0].total,
    selectedJobs: summary.rows[0].selected,
    companies: companies.rows.map((row) => row.company),
    countries: countries.rows.map((row) => row.country),
    totalResults: resultCount.rows[0].total,
    hasFacets,
    jobs: results.rows.map((job) => ({
      ...job,
      locations: [...new Set(job.locations)],
    })),
  };
}
