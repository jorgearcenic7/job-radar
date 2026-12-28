import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { isPanelConfigured, panelDb } from "../db";

const SESSION_DAYS = 30;
// `__Host-` obliga al navegador a exigir Secure, Path=/ y ningún Domain.
const COOKIE = "__Host-jr_session";

export type PanelUser = { id: string; username: string };

const hashToken = (token: string) => createHash("sha256").update(token).digest();

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  await panelDb().query(
    `WITH expired AS (
      DELETE FROM personal.sessions WHERE expires_at <= CURRENT_TIMESTAMP
    )
    INSERT INTO personal.sessions (token_hash, user_id, expires_at)
    VALUES ($1, $2, CURRENT_TIMESTAMP + make_interval(days => $3))`,
    [hashToken(token), userId, SESSION_DAYS],
  );
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) {
    await panelDb().query(
      "DELETE FROM personal.sessions WHERE token_hash = $1",
      [hashToken(token)],
    );
  }
  store.delete(COOKIE);
}

/** Una sola consulta por petición aunque la pidan varios componentes. */
export const currentUser = cache(async (): Promise<PanelUser | null> => {
  if (!isPanelConfigured) return null;
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;

  const { rows } = await panelDb().query<PanelUser>(
    `SELECT u.id, u.username
    FROM personal.sessions AS s
    JOIN personal.users AS u ON u.id = s.user_id
    WHERE s.token_hash = $1 AND s.expires_at > CURRENT_TIMESTAMP`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
});

/** Para la parte pública: si la base del panel falla, se ve como visitante. */
export async function visitor(): Promise<PanelUser | null> {
  try {
    return await currentUser();
  } catch (error) {
    // Next usa excepciones para marcar la página como dinámica.
    unstable_rethrow(error);
    console.error("panel_session_unavailable", error instanceof Error ? error.name : "unknown");
    return null;
  }
}

/**
 * Toda página, acción o ruta del panel empieza aquí. Las consultas reciben
 * después `user.id`: nunca un identificador que llegue del navegador. Con
 * `returnTo`, al entrar se vuelve a esa página.
 */
export async function requireUser(returnTo?: string): Promise<PanelUser> {
  const user = await currentUser();
  if (!user) {
    redirect(returnTo ? `/panel/acceso?${new URLSearchParams({ volver: returnTo })}` : "/panel/acceso");
  }
  return user;
}
