import "server-only";

import { panelDb } from "../db";
import { offerIdentity, type OfferName } from "./ranking";

/** Lo que ya está en Candidaturas y lo que la persona descartó. */
export async function getSeen(userId: string): Promise<OfferName[]> {
  const { rows } = await panelDb().query<OfferName>(
    `SELECT company, title FROM personal.applications WHERE user_id = $1
    UNION
    SELECT company, title FROM personal.hidden_offers WHERE user_id = $1`,
    [userId],
  );
  return rows;
}

export function withoutSeen<T extends OfferName>(offers: T[], seen: OfferName[]): T[] {
  const known = new Set(seen.map(offerIdentity));
  return offers.filter((offer) => !known.has(offerIdentity(offer)));
}

export async function countHidden(userId: string): Promise<number> {
  const { rows } = await panelDb().query<{ total: number }>(
    "SELECT count(*)::int AS total FROM personal.hidden_offers WHERE user_id = $1",
    [userId],
  );
  return rows[0].total;
}

export async function restoreAllOffers(userId: string): Promise<void> {
  await panelDb().query("DELETE FROM personal.hidden_offers WHERE user_id = $1", [userId]);
}

export async function hideOffer(userId: string, { company, title }: OfferName): Promise<void> {
  await panelDb().query(
    `INSERT INTO personal.hidden_offers (user_id, company, title)
    VALUES ($1, $2, $3)
    ON CONFLICT DO NOTHING`,
    [userId, company, title],
  );
}

export async function restoreOffer(userId: string, { company, title }: OfferName): Promise<void> {
  await panelDb().query(
    `DELETE FROM personal.hidden_offers
    WHERE user_id = $1 AND company = $2 AND title = $3`,
    [userId, company, title],
  );
}
