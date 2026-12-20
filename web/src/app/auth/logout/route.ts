import { NextResponse, type NextRequest } from "next/server";
import { parseOrigin } from "@/lib/auth/config";
import { endSession, SESSION_COOKIE } from "@/lib/auth/session";

/**
 * Cierra la sesión. Solo POST desde el propio origen: la cookie SameSite=Lax ya
 * no viaja en un POST de otro sitio, y la comprobación de Origin lo refuerza.
 * La revocación solo depende del origen y del almacén de sesiones.
 */
export async function POST(request: NextRequest) {
  const origin = parseOrigin(process.env.AUTH_ORIGIN);
  if (!origin || request.headers.get("origin") !== origin ||
      request.headers.get("host") !== new URL(origin).host) {
    return new NextResponse(null, { status: 403 });
  }
  const target = new URL("/login?logged_out=1", origin);
  const response = NextResponse.redirect(target, 303);
  try {
    await endSession(response, request.cookies.get(SESSION_COOKIE)?.value);
  } catch (error) {
    console.error("auth_session_revoke_failed", error instanceof Error ? error.name : "unknown");
    return new NextResponse("No se pudo cerrar la sesión. Inténtalo de nuevo.", { status: 503 });
  }
  return response;
}
