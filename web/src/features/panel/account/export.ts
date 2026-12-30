import "server-only";

import { getAlerts } from "../alerts/repository";
import { getApplications } from "../applications/repository";
import { panelDb } from "../db";
import { getRatings } from "../for-you/ratings";
import { getAnswers, getProfile } from "../profile/repository";

/** Todo lo que el panel guarda de una persona, salvo contraseñas y claves. */
export async function exportData(userId: string) {
  const [profile, answers, applications, alerts, hidden, ratings, mail] = await Promise.all([
    getProfile(userId),
    getAnswers(userId),
    getApplications(userId),
    getAlerts(userId),
    panelDb().query(
      "SELECT company, title FROM personal.hidden_offers WHERE user_id = $1 ORDER BY company, title",
      [userId],
    ),
    getRatings(userId),
    panelDb().query(
      `SELECT received_at AS "receivedAt", subject, company, title, status
      FROM personal.mail_messages WHERE user_id = $1 ORDER BY received_at`,
      [userId],
    ),
  ]);
  return { profile, answers, applications, alerts, hiddenOffers: hidden.rows, ratings, mail: mail.rows };
}
