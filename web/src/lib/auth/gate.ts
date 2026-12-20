import { isWellFormedSessionToken } from "./session-store.ts";

// Únicas rutas accesibles sin sesión: el login y su flujo con GitHub.
const PUBLIC_PATHS = new Set([
  "/login",
  "/auth/github",
  "/auth/github/callback",
  "/auth/logout",
]);

type GateDecision =
  | { kind: "allow" }
  | { kind: "semantic"; pathname: string }
  | { kind: "unauthorized" }
  | { kind: "login"; next: string | null };

/**
 * Las páginas validan la sesión en su render y junto a los datos.
 * Las API y los recursos e5 deben comprobarla antes de servir una respuesta.
 */
export async function gate(
  pathname: string,
  search: string,
  sessionCookie: string | undefined,
  readOwner: (token: string) => Promise<string | null>,
): Promise<GateDecision> {
  if (PUBLIC_PATHS.has(pathname)) return { kind: "allow" };

  // Next comprueba también la ruta decodificada al resolver archivos de public.
  // Este valor solo clasifica la petición y no se reenvía al router.
  let resourcePath = pathname;
  try {
    resourcePath = decodeURIComponent(pathname);
  } catch {
    // Si la codificación es inválida, Next conserva la ruta literal.
  }
  const resource = /^\/(api|semantic)(?:\/|$)/i.exec(resourcePath)?.[1].toLowerCase();
  const hasToken = isWellFormedSessionToken(sessionCookie);
  if (resource) {
    if (!hasToken || !await readOwner(sessionCookie)) return { kind: "unauthorized" };
    if (resource === "semantic") return { kind: "semantic", pathname: resourcePath };
    return { kind: "allow" };
  }
  if (hasToken) return { kind: "allow" };
  return { kind: "login", next: pathname === "/" && !search ? null : pathname + search };
}
