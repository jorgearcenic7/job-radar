import "server-only";

import { panelDb } from "../db";
import type { Rating } from "./accuracy";
import type { OfferName } from "./ranking";

/** La web se publica al fusionar y la migración 015 es manual. */
async function ifMigrated<T>(query: Promise<T>): Promise<T | null> {
  try {
    return await query;
  } catch (error) {
    if ((error as { code?: string }).code === "42P01") return null;
    throw error;
  }
}

export async function getRatings(userId: string): Promise<Rating[]> {
  const result = await ifMigrated(
    panelDb().query<Rating>(
      "SELECT interested, fit FROM personal.offer_ratings WHERE user_id = $1",
      [userId],
    ),
  );
  return result?.rows ?? [];
}

export async function saveRating(
  userId: string,
  { company, title }: OfferName,
  { interested, fit }: Rating,
): Promise<void> {
  await ifMigrated(
    panelDb().query(
      `INSERT INTO personal.offer_ratings (user_id, company, title, interested, fit)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (user_id, company, title) DO UPDATE
      SET interested = EXCLUDED.interested, fit = EXCLUDED.fit,
        rated_at = CURRENT_TIMESTAMP`,
      [userId, company, title, interested, fit],
    ),
  );
}

export async function removeRating(userId: string, { company, title }: OfferName): Promise<void> {
  await ifMigrated(
    panelDb().query(
      `DELETE FROM personal.offer_ratings
      WHERE user_id = $1 AND company = $2 AND title = $3`,
      [userId, company, title],
    ),
  );
}
