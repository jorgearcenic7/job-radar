import "server-only";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { cache } from "react";
import { readSessionOwner, SESSION_COOKIE } from "./session";

/**
 * ID de GitHub del propietario si la sesión es válida y pertenece a la cuenta
 * autorizada. Cambiar AUTH_GITHUB_USER_ID invalida las sesiones anteriores.
 */
export const currentOwner = cache(async (): Promise<string | null> => {
  return readSessionOwner((await cookies()).get(SESSION_COOKIE)?.value);
});

/** Autorización de servidor: toda página o lectura de datos privada la llama. */
export async function requireOwner(): Promise<string> {
  const owner = await currentOwner();
  if (!owner) redirect("/login");
  return owner;
}
