import { NextRequest, NextResponse } from "next/server";

import { ollamaOrigin } from "./features/ats/review/generative/ollama.ts";
import { gate } from "./lib/auth/gate.ts";
import { readSessionOwner, SESSION_COOKIE } from "./lib/auth/session";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const decision = await gate(pathname, search, token, readSessionOwner);
  if (decision.kind === "unauthorized") {
    return new NextResponse(null, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  if (decision.kind === "login") {
    const login = new URL("/login", request.url);
    if (decision.next) login.searchParams.set("next", decision.next);
    return NextResponse.redirect(login, { headers: { "Cache-Control": "no-store" } });
  }
  if (decision.kind === "semantic") {
    const versioned = /^\/semantic\/e5-small-[0-9a-f]+\//.test(decision.pathname);
    return NextResponse.next({
      headers: {
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Cache-Control": versioned ? "private, max-age=31536000, immutable" : "private, no-cache",
      },
    });
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDevelopment = process.env.NODE_ENV === "development";
  const contentSecurityPolicy = `
    default-src 'self';
    script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ""};
    style-src 'self' 'nonce-${nonce}';
    img-src 'self' blob: data:;
    font-src 'self';
    worker-src 'self';
    connect-src 'self' ${ollamaOrigin};
    object-src 'none';
    base-uri 'self';
    form-action 'self';
    frame-ancestors 'none';
    upgrade-insecure-requests;
  `
    .replace(/\s{2,}/g, " ")
    .trim();

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);

  return response;
}

export const config = {
  matcher: ["/((?!_next/static/|_next/image(?:/|$)|favicon\\.ico$).*)"],
};
