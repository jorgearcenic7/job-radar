import { NextResponse, type NextRequest } from "next/server";
import { readAuthConfig } from "@/lib/auth/config";
import { OAUTH_COOKIE, completeGithubLogin } from "@/lib/auth/github";
import { authCookieAttributes, startSession } from "@/lib/auth/session";

/** Recibe a GitHub, valida state y cuenta, y crea la sesión del propietario. */
export async function GET(request: NextRequest) {
  const config = readAuthConfig();
  if (!config) {
    return NextResponse.redirect(new URL("/login?error=config", request.nextUrl.origin));
  }
  if (request.headers.get("host") !== new URL(config.origin).host) {
    return new NextResponse(null, { status: 400 });
  }

  const params = request.nextUrl.searchParams;
  const result = await completeGithubLogin({
    config,
    code: params.get("code"),
    state: params.get("state"),
    error: params.get("error"),
    cookie: request.cookies.get(OAUTH_COOKIE)?.value,
  });

  const login = new URL("/login", config.origin);
  let response: NextResponse;
  if (result.ok) {
    response = NextResponse.redirect(new URL(result.returnTo, config.origin), 303);
    try {
      await startSession(response, config);
      console.info("auth_login_succeeded");
    } catch (error) {
      console.error("auth_session_create_failed", error instanceof Error ? error.name : "unknown");
      login.searchParams.set("error", "session");
      response = NextResponse.redirect(login, 303);
    }
  } else {
    console.warn(`auth_login_failed reason=${result.reason}`);
    login.searchParams.set("error", result.reason);
    response = NextResponse.redirect(login, 303);
  }
  // La cookie temporal es de un solo uso, tanto si el login sale bien como si no.
  response.cookies.set(OAUTH_COOKIE, "", {
    ...authCookieAttributes,
    maxAge: 0,
  });
  return response;
}
