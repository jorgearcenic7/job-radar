import "server-only";
import { unstable_cache } from "next/cache";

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

/** Lo que no depende de los filtros. Solo cambia con cada ingesta. */
type RadarFacts = {
  /**
   * Hay ofertas con zona, puesto y años. La migración 007 crea las columnas
   * vacías y las rellena la siguiente ingesta: hasta entonces esos filtros no
   * encontrarían nada, así que se ocultan.
   */
  hasFacets: boolean;
  /** En ISO: la caché guarda JSON. */
  updatedAt: string | null;
  totalJobs: number;
  selectedJobs: number;
  companies: string[];
  countries: string[];
};

const FACTS_SECONDS = 300;

/**
 * Una sola consulta y guardada unos minutos: solo cambia una vez al día y sin
 * caché cada búsqueda repetía el recuento de toda la tabla. `period` forma parte
 * de la clave: al caducar, Next serviría antes el dato viejo, y quien entra una
 * vez al día vería siempre el recuento y la fecha del día anterior.
 */
const cachedRadarFacts = unstable_cache(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async (period: number): Promise<RadarFacts> => {
    const { rows } = await db.query<RadarFacts>(
      `WITH latest AS (
        SELECT MAX(last_seen_at) AS seen_at FROM jobs WHERE active
      ), current_jobs AS (
        SELECT company, countries, selected, facets_version
        FROM jobs, latest
        WHERE active
          AND last_seen_at >= latest.seen_at - make_interval(days => $1)
      )
      SELECT
        to_char(
          (SELECT seen_at FROM latest) AT TIME ZONE 'UTC',
          'YYYY-MM-DD"T"HH24:MI:SS"Z"'
        ) AS "updatedAt",
        COALESCE(BOOL_OR(facets_version IS NOT NULL), FALSE) AS "hasFacets",
        COUNT(*)::int AS "totalJobs",
        COUNT(*) FILTER (WHERE selected)::int AS "selectedJobs",
        COALESCE(ARRAY_AGG(DISTINCT company ORDER BY company), '{}')
          AS companies,
        ARRAY(
          SELECT DISTINCT country
          FROM current_jobs, unnest(countries) AS country
          WHERE country <> ''
          ORDER BY country
        ) AS countries
      FROM current_jobs`,
      [STALE_AFTER_DAYS],
    );
    return rows[0];
  },
  ["radar-facts"],
  { revalidate: FACTS_SECONDS },
);
const getRadarFacts = () => cachedRadarFacts(Math.floor(Date.now() / 1000 / FACTS_SECONDS));

export type Job = {
  source: string;
  source_job_id: string;
  company: string;
  title: string;
  salary_text: string | null;
  min_years: number | null;
  selected: boolean;
  match_status: string | null;
  first_seen_at: Date;
  /** Vacantes de la misma empresa y título agrupadas en esta ficha. */
  openings: number;
  /** Ubicaciones distintas del grupo, sin repetir. */
  locations: string[];
};

export type JobBoard = Omit<RadarFacts, "updatedAt"> & {
  secondsSinceUpdate: number | null;
  /** Fichas, con las vacantes repetidas ya agrupadas. */
  totalResults: number;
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

/**
 * Una empresa publica el mismo puesto una vez por ciudad o por vacante: se
 * muestra la más reciente con el resto agrupado. Primero agrupa con columnas
 * cortas y solo después lee las fichas de la página.
 */
async function findOffers(filters: JobFilters, offset: number) {
  const condition = jobFilterCondition(filters, { firstParam: 4 });
  const { rows } = await db.query<{ total: number; jobs: (Job & { first_seen_at: string })[] }>(
    `WITH roles AS MATERIALIZED (
      SELECT
        (ARRAY_AGG(ctid ORDER BY selected DESC, first_seen_at DESC, source_job_id))[1]
          AS shown,
        BOOL_OR(selected) AS selected,
        MAX(first_seen_at) FILTER (WHERE selected) AS selected_at,
        MAX(first_seen_at) AS seen_at,
        COUNT(*)::int AS openings,
        COALESCE(
          ARRAY_AGG(DISTINCT location) FILTER (WHERE location <> ''), '{}'
        ) AS locations
      FROM jobs
      WHERE active
        AND last_seen_at >= (
          SELECT MAX(last_seen_at) FROM jobs WHERE active
        ) - make_interval(days => $1)
        AND ${condition.sql}
      GROUP BY company, lower(title)
    ), page AS (
      SELECT * FROM roles
      ORDER BY selected DESC, COALESCE(selected_at, seen_at) DESC, shown
      LIMIT $2
      OFFSET $3
    )
    SELECT
      (SELECT COUNT(*)::int FROM roles) AS total,
      COALESCE((
        SELECT json_agg(json_build_object(
          'source', jobs.source,
          'source_job_id', jobs.source_job_id,
          'company', jobs.company,
          'title', jobs.title,
          'salary_text', jobs.salary_text,
          'min_years', jobs.min_years,
          'selected', jobs.selected,
          'match_status', jobs.match_status,
          'first_seen_at', jobs.first_seen_at,
          'openings', page.openings,
          'locations', page.locations
        ) ORDER BY page.selected DESC, COALESCE(selected_at, seen_at) DESC, shown)
        FROM page
        JOIN jobs ON jobs.ctid = page.shown
      ), '[]') AS jobs`,
    [STALE_AFTER_DAYS, PAGE_SIZE, offset, ...condition.params],
  );
  const [{ total, jobs }] = rows;
  return {
    total,
    jobs: jobs.map((job) => ({ ...job, first_seen_at: new Date(job.first_seen_at) })),
  };
}

export async function getJobBoard(
  filters: JobFilters,
  offset: number,
): Promise<JobBoard> {
  const [{ updatedAt, ...facts }, { total, jobs }] = await Promise.all([
    getRadarFacts(),
    findOffers(filters, offset),
  ]);

  return {
    ...facts,
    secondsSinceUpdate: updatedAt
      ? Math.max(0, Math.round((Date.now() - Date.parse(updatedAt)) / 1000))
      : null,
    totalResults: total,
    jobs,
  };
}
