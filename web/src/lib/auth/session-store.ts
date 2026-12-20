import { createHash, randomBytes } from "node:crypto";

/** Duración absoluta de una sesión. No se renueva al usarla. */
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

/**
 * `__Host-` obliga a Secure, Path=/ y sin Domain: ningún subdominio puede
 * fijarla. Chrome y Edge aceptan cookies Secure en http://localhost.
 */
export const SESSION_COOKIE = "__Host-jr_session";

/** El subconjunto de `pg.Pool` que necesita el almacén. */
export type Queryable = {
  query<Row>(
    text: string,
    values: unknown[],
  ): Promise<{ rows: Row[]; rowCount: number | null }>;
};

// 32 bytes aleatorios en base64url sin relleno: siempre 43 caracteres.
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function isWellFormedSessionToken(token: unknown): token is string {
  return typeof token === "string" && TOKEN_PATTERN.test(token);
}

/** La base de datos solo conoce este hash, nunca el token de la cookie. */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * Guarda una sesión nueva y elimina las caducadas. La expiración la calcula
 * PostgreSQL para que no dependa del reloj de cada instancia de Vercel.
 */
export async function insertSession(
  db: Queryable,
  token: string,
  githubUserId: string,
): Promise<Date> {
  if (!isWellFormedSessionToken(token)) throw new Error("invalid-session-token");
  await db.query("DELETE FROM public.web_sessions WHERE expires_at <= CURRENT_TIMESTAMP", []);
  const { rows } = await db.query<{ expires_at: Date }>(
    `INSERT INTO public.web_sessions (token_hash, github_user_id, expires_at)
     VALUES ($1, $2, CURRENT_TIMESTAMP + make_interval(secs => $3))
     RETURNING expires_at`,
    [hashSessionToken(token), githubUserId, SESSION_TTL_SECONDS],
  );
  return rows[0].expires_at;
}

/** Devuelve el usuario de GitHub de una sesión vigente, o null. */
export async function findSessionUser(
  db: Queryable,
  token: unknown,
): Promise<string | null> {
  if (!isWellFormedSessionToken(token)) return null;
  const { rows } = await db.query<{ github_user_id: string }>(
    `SELECT github_user_id::text AS github_user_id
     FROM public.web_sessions
     WHERE token_hash = $1 AND expires_at > CURRENT_TIMESTAMP`,
    [hashSessionToken(token)],
  );
  return rows[0]?.github_user_id ?? null;
}

export async function deleteSession(db: Queryable, token: unknown): Promise<void> {
  if (!isWellFormedSessionToken(token)) return;
  await db.query("DELETE FROM public.web_sessions WHERE token_hash = $1", [
    hashSessionToken(token),
  ]);
}
