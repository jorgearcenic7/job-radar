import "server-only";

import { panelDb } from "../db";
import type { AlertOffer } from "./alert-offer";

/** Una alerta no dice cuándo se cierra la vacante: pasado este plazo se borra. */
const KEEP_DAYS = 21;

export async function saveAlerts(userId: string, offers: AlertOffer[]): Promise<{ recorded: number }> {
  await panelDb().query(
    `DELETE FROM personal.alert_offers
    WHERE user_id = $1 AND received_at < CURRENT_TIMESTAMP - make_interval(days => $2)`,
    [userId, KEEP_DAYS],
  );
  const { rowCount } = await panelDb().query(
    `INSERT INTO personal.alert_offers
      (user_id, linkedin_id, company, title, location, received_at)
    SELECT $1, id, company, title, location, received_at
    FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::timestamptz[])
      AS offer(id, company, title, location, received_at)
    ON CONFLICT DO NOTHING`,
    [
      userId,
      offers.map(({ id }) => id),
      offers.map(({ company }) => company),
      offers.map(({ title }) => title),
      offers.map(({ location }) => location),
      offers.map(({ receivedAt }) => receivedAt),
    ],
  );
  return { recorded: rowCount ?? 0 };
}

export async function getAlerts(userId: string): Promise<AlertOffer[]> {
  const { rows } = await panelDb().query<Omit<AlertOffer, "receivedAt"> & { receivedAt: Date }>(
    `SELECT linkedin_id AS id, company, title, location, received_at AS "receivedAt"
    FROM personal.alert_offers
    WHERE user_id = $1
      AND received_at >= CURRENT_TIMESTAMP - make_interval(days => $2)
    ORDER BY received_at DESC, linkedin_id`,
    [userId, KEEP_DAYS],
  );
  return rows.map((row) => ({ ...row, receivedAt: row.receivedAt.toISOString() }));
}

export async function getAlert(userId: string, id: string): Promise<{ company: string; title: string } | null> {
  const { rows } = await panelDb().query<{ company: string; title: string }>(
    "SELECT company, title FROM personal.alert_offers WHERE user_id = $1 AND linkedin_id = $2",
    [userId, id],
  );
  return rows[0] ?? null;
}
