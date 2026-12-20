import "server-only";

import type { NextResponse } from "next/server";
import { readAuthConfig, type AuthConfig } from "./config";
import { createSessionPool } from "./session-pool";
import {
  SESSION_COOKIE,
  deleteSession,
  findSessionUser,
  insertSession,
  isWellFormedSessionToken,
  newSessionToken,
} from "./session-store";

export { SESSION_COOKIE };

export const authCookieAttributes = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
} as const;

let pool: ReturnType<typeof createSessionPool> | undefined;

function sessionDb(connectionString: string) {
  return pool ??= createSessionPool(connectionString);
}

/** Crea la sesión en Neon y entrega al navegador solo el token opaco. */
export async function startSession(
  response: NextResponse,
  config: AuthConfig,
): Promise<void> {
  const token = newSessionToken();
  const expires = await insertSession(sessionDb(config.sessionDatabaseUrl), token, config.allowedUserId);
  response.cookies.set(SESSION_COOKIE, token, { ...authCookieAttributes, expires });
}

export async function readSessionOwner(token: string | undefined): Promise<string | null> {
  if (!isWellFormedSessionToken(token)) return null;
  const config = readAuthConfig();
  if (!config) return null;
  const userId = await findSessionUser(sessionDb(config.sessionDatabaseUrl), token);
  return userId === config.allowedUserId ? userId : null;
}

/** Revoca la sesión en el servidor y borra la cookie del navegador. */
export async function endSession(
  response: NextResponse,
  token: string | undefined,
): Promise<void> {
  if (isWellFormedSessionToken(token)) {
    const connectionString = process.env.AUTH_SESSION_DATABASE_URL;
    if (!connectionString) throw new Error("AUTH_SESSION_DATABASE_URL is not configured");
    await deleteSession(sessionDb(connectionString), token);
  }
  response.cookies.set(SESSION_COOKIE, "", { ...authCookieAttributes, maxAge: 0 });
}
