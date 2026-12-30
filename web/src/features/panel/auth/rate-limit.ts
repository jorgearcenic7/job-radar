import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";

import { panelDb } from "../db";

const WINDOW_MINUTES = 15;
const MAX_PER_NETWORK = 10;
const MAX_PER_USERNAME = 20;

const subject = (kind: string, value: string) =>
  createHash("sha256").update(`${kind}:${value}`).digest("base64url");

/**
 * Registra el intento y dice si se puede continuar. Cuenta también los
 * aciertos: es más simple y nadie entra diez veces en un cuarto de hora.
 */
export async function allowAttempt(username: string): Promise<boolean> {
  // Vercel sobrescribe esta cabecera con la IP real del visitante.
  const forwarded = (await headers()).get("x-forwarded-for") ?? "";
  const network = subject("network", forwarded.split(",")[0].trim());
  const user = subject("username", username);

  const { rows } = await panelDb().query<{ network: number; username: number }>(
    `WITH expired AS (
      DELETE FROM personal.login_attempts
      WHERE attempted_at < CURRENT_TIMESTAMP - make_interval(mins => $3)
    ), registered AS (
      INSERT INTO personal.login_attempts (subject) VALUES ($1), ($2)
    )
    SELECT
      COUNT(*) FILTER (WHERE subject = $1)::int AS network,
      COUNT(*) FILTER (WHERE subject = $2)::int AS username
    FROM personal.login_attempts
    WHERE subject IN ($1, $2)
      AND attempted_at >= CURRENT_TIMESTAMP - make_interval(mins => $3)`,
    [network, user, WINDOW_MINUTES],
  );
  return (
    rows[0].network < MAX_PER_NETWORK && rows[0].username < MAX_PER_USERNAME
  );
}
