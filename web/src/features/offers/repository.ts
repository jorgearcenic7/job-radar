import "server-only";

import type { RadarOfferKey } from "@/features/ats/presentation/radar-offer";
import { db } from "@/lib/db";

export type Offer = {
  company: string;
  title: string;
  location: string;
  url: string;
  salary: string | null;
  minYears: number | null;
  zones: string[];
  description: string;
  firstSeenAt: Date;
  active: boolean;
};

/** Incluye las cerradas: una candidatura guardada debe poder abrirse. */
export async function getOffer({ source, job }: RadarOfferKey): Promise<Offer | null> {
  const { rows } = await db.query<Offer>(
    `SELECT
      company,
      title,
      COALESCE(location, '') AS location,
      url,
      salary_text AS salary,
      min_years AS "minYears",
      zones,
      COALESCE(description, '') AS description,
      first_seen_at AS "firstSeenAt",
      active
    FROM jobs
    WHERE source = $1 AND source_job_id = $2`,
    [source, job],
  );
  return rows[0] ?? null;
}
