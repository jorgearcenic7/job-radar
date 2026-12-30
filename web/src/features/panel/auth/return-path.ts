const HOME = "/panel";
const BASE = "http://panel.invalid";

/** Página del panel a la que volver tras entrar. Nunca otra web ni otra zona. */
export function returnPath(value: unknown): string {
  if (typeof value !== "string" || !URL.canParse(value, BASE)) return HOME;
  const { origin, pathname, search } = new URL(value, BASE);
  const isPanel = pathname === HOME || pathname.startsWith(`${HOME}/`);
  return origin === BASE && isPanel ? pathname + search : HOME;
}
