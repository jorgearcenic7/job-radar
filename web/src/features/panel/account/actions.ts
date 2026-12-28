"use server";

import { panelDb } from "../db";
import {
  hashPassword,
  isAcceptablePassword,
  MIN_PASSWORD_LENGTH,
  verifyPassword,
} from "../auth/password";
import { allowAttempt } from "../auth/rate-limit";
import { createSession, destroySession, requireUser, type PanelUser } from "../auth/session";
import type { FormState } from "../profile/actions";

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** Una sesión abierta en un dispositivo ajeno no basta para cambios graves. */
async function confirmPassword(user: PanelUser, password: string): Promise<string | null> {
  if (!(await allowAttempt(user.username))) {
    return "Demasiados intentos. Espera 15 minutos y vuelve a probar.";
  }
  const { rows } = await panelDb().query<{ password_hash: string }>(
    "SELECT password_hash FROM personal.users WHERE id = $1",
    [user.id],
  );
  const matches = await verifyPassword(password, rows[0]?.password_hash ?? null);
  return matches ? null : "La contraseña actual no es correcta.";
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const password = field(form, "newPassword");
  if (!isAcceptablePassword(password)) {
    return { ok: false, message: `La contraseña nueva necesita al menos ${MIN_PASSWORD_LENGTH} caracteres.` };
  }
  const error = await confirmPassword(user, field(form, "password"));
  if (error) return { ok: false, message: error };

  // En la misma sentencia: nadie sigue dentro con la contraseña anterior.
  await panelDb().query(
    `WITH closed AS (DELETE FROM personal.sessions WHERE user_id = $1)
    UPDATE personal.users SET password_hash = $2 WHERE id = $1`,
    [user.id, await hashPassword(password)],
  );
  await createSession(user.id);
  return { ok: true, message: "Contraseña cambiada. Se han cerrado las demás sesiones." };
}

/** Borra la cuenta y, en cascada, todo lo que guarda el panel de ella. */
export async function deleteAccount(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const error = await confirmPassword(user, field(form, "password"));
  if (error) return { ok: false, message: error };

  await panelDb().query("DELETE FROM personal.users WHERE id = $1", [user.id]);
  await destroySession();
  return { ok: true, message: "Cuenta borrada." };
}
