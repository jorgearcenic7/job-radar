import "server-only";

import { db } from "@/lib/db";

import type { Profile } from "../profile/profile";
import { isExcluded, type Candidate } from "./ranking";

const STALE_AFTER_DAYS = 7;
const NEW_JOB_DAYS = 3;
const MAX_CANDIDATES = 600;

/**
 * Ofertas activas que se pueden hacer desde las zonas del perfil, sin puestos
 * sénior, sin las que piden más años y sin lo que la persona descartó. No filtra por puesto: eso lo decide el
 * navegador, que puede usar el modelo local. Si hay demasiadas, conserva antes
 * las del tipo o título buscado. Con `period`, solo los puestos cuya primera
 * publicación cae en él: una sede más de un puesto conocido no es una novedad.
 */
export async function getCandidates(
  profile: Profile,
  period?: { since: Date; until: Date },
): Promise<Candidate[]> {
  const { rows } = await db.query<Candidate>(
    `WITH reachable AS (
      SELECT *,
        COALESCE(role_family = ANY($3), FALSE) OR EXISTS (
          SELECT 1 FROM unnest($4::text[]) AS target
          WHERE strpos(lower(title), lower(target)) > 0
        ) AS wanted,
        ROW_NUMBER() OVER same_role AS position,
        MIN(first_seen_at) OVER (
          PARTITION BY company, lower(title)
        ) AS role_seen_at,
        ARRAY_REMOVE(ARRAY_AGG(location) OVER (
          PARTITION BY company, lower(title)
        ), NULL) AS locations
      FROM jobs
      WHERE active
        AND last_seen_at >= (
          SELECT MAX(last_seen_at) - make_interval(days => $5)
          FROM jobs WHERE active
        )
        AND zones && $1
        AND level IS DISTINCT FROM 'senior'
        AND COALESCE(min_years, 0) <= $2
      WINDOW same_role AS (
        PARTITION BY company, lower(title)
        ORDER BY first_seen_at DESC, source_job_id
      )
    )
    SELECT
      source,
      source_job_id AS job,
      company,
      title,
      locations,
      zones,
      role_family AS family,
      min_years AS "minYears",
      salary_text AS salary,
      first_seen_at >= CURRENT_TIMESTAMP - make_interval(days => $6) AS "isNew"
    FROM reachable
    WHERE position = 1
      AND ($8::timestamptz IS NULL OR role_seen_at > $8)
      AND ($9::timestamptz IS NULL OR role_seen_at <= $9)
    ORDER BY wanted DESC, first_seen_at DESC, source, source_job_id
    LIMIT $7`,
    [
      profile.zones,
      profile.maxYears,
      profile.targetFamilies,
      profile.targetTitles,
      STALE_AFTER_DAYS,
      NEW_JOB_DAYS,
      MAX_CANDIDATES,
      period?.since ?? null,
      period?.until ?? null,
    ],
  );
  return rows
    .filter((row) => !isExcluded(row, profile.excludedTerms))
    .map((row) => ({ ...row, locations: [...new Set(row.locations)] }));
}

export type OfferKey = { source: string; job: string };

export async function getDescriptions(
  keys: OfferKey[],
): Promise<(OfferKey & { description: string })[]> {
  const { rows } = await db.query<OfferKey & { description: string }>(
    `SELECT source, source_job_id AS job, description
    FROM jobs
    JOIN unnest($1::text[], $2::text[]) AS wanted(source, source_job_id)
      USING (source, source_job_id)
    WHERE active AND description <> ''`,
    [keys.map(({ source }) => source), keys.map(({ job }) => job)],
  );
  return rows;
}
