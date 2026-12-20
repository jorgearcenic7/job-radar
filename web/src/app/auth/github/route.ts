import { NextResponse, type NextRequest } from "next/server";
import { readAuthConfig } from "@/lib/auth/config";
import { OAUTH_COOKIE, OAUTH_COOKIE_MAX_AGE, safeReturnTo, startGithubLogin } from "@/lib/auth/github";
import { authCookieAttributes, readSessionOwner, SESSION_COOKIE } from "@/lib/auth/session";

/** Inicia el login: guarda state y PKCE en una cookie y redirige a GitHub. */
export async function GET(request: NextRequest) {
  const config = readAuthConfig();
  if (!config) {
    return NextResponse.redirect(new URL("/login?error=config", request.nextUrl.origin));
  }
  const next = safeReturnTo(request.nextUrl.searchParams.get("next"));
  // Next puede reconstruir nextUrl con el host interno del servidor.
  if (request.headers.get("host") !== new URL(config.origin).host) {
    const login = new URL("/login", config.origin);
    if (next !== "/") login.searchParams.set("next", next);
    return NextResponse.redirect(login);
  }
  if (await readSessionOwner(request.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.redirect(new URL(next, config.origin));
  }

  const { location, cookie } = startGithubLogin(config, next);
  const response = NextResponse.redirect(location);
  response.cookies.set(OAUTH_COOKIE, cookie, {
    // Lax: el callback llega como navegación de primer nivel desde github.com.
    ...authCookieAttributes,
    maxAge: OAUTH_COOKIE_MAX_AGE,
  });
  return response;
}
