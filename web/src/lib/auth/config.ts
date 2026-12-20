/** Configuración de acceso. Solo la leen módulos de servidor. */
export type AuthConfig = {
  clientId: string;
  clientSecret: string;
  /** ID numérico de la única cuenta de GitHub autorizada. */
  allowedUserId: string;
  /** Origen público exacto de la web, sin ruta: https://… o http://localhost. */
  origin: string;
  callbackUrl: string;
  sessionDatabaseUrl: string;
};

type Env = Record<string, string | undefined>;

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function parseOrigin(value: string | undefined): string | null {
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const secure =
    url.protocol === "https:" ||
    (url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname));
  return secure && value === url.origin ? url.origin : null;
}

function isSessionDatabaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "postgresql:" || url.protocol === "postgres:") &&
      Boolean(url.hostname && url.username && url.pathname.length > 1);
  } catch {
    return false;
  }
}

export function readAuthConfig(env: Env = process.env): AuthConfig | null {
  const clientId = env.GITHUB_CLIENT_ID ?? "";
  const clientSecret = env.GITHUB_CLIENT_SECRET?.trim() ?? "";
  const allowedUserId = env.AUTH_GITHUB_USER_ID ?? "";
  const origin = parseOrigin(env.AUTH_ORIGIN);
  const sessionDatabaseUrl = env.AUTH_SESSION_DATABASE_URL ?? "";
  if (
    !/^[A-Za-z0-9._-]{8,100}$/.test(clientId) ||
    clientSecret.length < 20 ||
    !/^[1-9][0-9]*$/.test(allowedUserId) ||
    !Number.isSafeInteger(Number(allowedUserId)) ||
    !origin ||
    !isSessionDatabaseUrl(sessionDatabaseUrl)
  ) return null;
  return {
    clientId,
    clientSecret,
    allowedUserId,
    origin,
    callbackUrl: `${origin}/auth/github/callback`,
    sessionDatabaseUrl,
  };
}
