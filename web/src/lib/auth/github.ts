import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import type { AuthConfig } from "./config.ts";

// Direcciones fijas: nunca se toman de la petición ni del entorno.
const AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const TOKEN_URL = "https://github.com/login/oauth/access_token";
const USER_URL = "https://api.github.com/user";
const GITHUB_TIMEOUT_MS = 10_000;

/** Cookie temporal que une el inicio del login con su callback. */
export const OAUTH_COOKIE = "__Host-jr_oauth";
export const OAUTH_COOKIE_MAX_AGE = 10 * 60;

export type LoginFailure =
  | "denied"
  | "state"
  | "exchange"
  | "profile"
  | "forbidden";

export type LoginResult =
  | { ok: true; returnTo: string }
  | { ok: false; reason: LoginFailure };

type OAuthState = { state: string; verifier: string; returnTo: string };

const random = () => randomBytes(32).toString("base64url");

/** Solo rutas internas: evita redirecciones abiertas tras el login. */
export function safeReturnTo(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\u0000-\u001f\u007f]/.test(value)
  ) return "/";
  const { pathname, search } = new URL(value, "https://job-radar.invalid");
  if (pathname !== "/" && pathname !== "/ats") return "/";
  const target = pathname + search;
  return target.length <= 2048 ? target : "/";
}

export function pkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier, "ascii").digest("base64url");
}

/** URL de autorización de GitHub y valor de la cookie temporal. */
export function startGithubLogin(
  config: AuthConfig,
  returnTo: unknown,
): { location: string; cookie: string } {
  const pending: OAuthState = {
    state: random(),
    verifier: random(),
    returnTo: safeReturnTo(returnTo),
  };
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.callbackUrl,
    // Sin scopes: basta el perfil público para conocer el ID numérico.
    scope: "",
    state: pending.state,
    code_challenge: pkceChallenge(pending.verifier),
    code_challenge_method: "S256",
    allow_signup: "false",
  }).toString();
  return {
    location: url.toString(),
    cookie: Buffer.from(JSON.stringify(pending)).toString("base64url"),
  };
}

export function readOAuthCookie(value: unknown): OAuthState | null {
  if (typeof value !== "string" || value.length > 4096) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    const token = /^[A-Za-z0-9_-]{43}$/;
    if (
      typeof parsed?.state === "string" &&
      token.test(parsed.state) &&
      typeof parsed.verifier === "string" &&
      token.test(parsed?.verifier) &&
      typeof parsed?.returnTo === "string"
    ) {
      return { state: parsed.state, verifier: parsed.verifier, returnTo: safeReturnTo(parsed.returnTo) };
    }
  } catch {
    // Una cookie corrupta equivale a no tenerla.
  }
  return null;
}

function sameValue(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function exchangeCode(
  config: AuthConfig,
  code: string,
  verifier: string,
  fetcher: typeof fetch,
): Promise<string | null> {
  const response = await fetcher(TOKEN_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.callbackUrl,
      code_verifier: verifier,
    }),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { access_token?: unknown };
  return typeof body.access_token === "string" && body.access_token ? body.access_token : null;
}

async function fetchUserId(token: string, fetcher: typeof fetch): Promise<string | null> {
  const response = await fetcher(USER_URL, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "job-radar",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
  });
  if (!response.ok) return null;
  const { id } = (await response.json()) as { id?: unknown };
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? String(id) : null;
}

/**
 * Valida el callback y comprueba que la cuenta es la autorizada. El token de
 * GitHub solo se usa para leer el ID y no se guarda.
 */
export async function completeGithubLogin(
  input: {
    config: AuthConfig;
    code: string | null;
    state: string | null;
    error: string | null;
    cookie: string | undefined;
  },
  fetcher: typeof fetch = fetch,
): Promise<LoginResult> {
  const pending = readOAuthCookie(input.cookie);
  if (!pending || !input.state || !sameValue(input.state, pending.state)) {
    return { ok: false, reason: "state" };
  }
  if (input.error) return { ok: false, reason: input.error === "access_denied" ? "denied" : "exchange" };
  if (!input.code || input.code.length > 512) return { ok: false, reason: "exchange" };

  let token: string | null;
  try {
    token = await exchangeCode(input.config, input.code, pending.verifier, fetcher);
  } catch {
    token = null;
  }
  if (!token) return { ok: false, reason: "exchange" };

  let userId: string | null;
  try {
    userId = await fetchUserId(token, fetcher);
  } catch {
    userId = null;
  }
  if (!userId) return { ok: false, reason: "profile" };
  if (!sameValue(userId, input.config.allowedUserId)) return { ok: false, reason: "forbidden" };
  return { ok: true, returnTo: pending.returnTo };
}
