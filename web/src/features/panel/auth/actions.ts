"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";

import { panelDb } from "../db";
import {
  hashPassword,
  isAcceptablePassword,
  MIN_PASSWORD_LENGTH,
  needsRehash,
  verifyPassword,
} from "./password";
import { allowAttempt } from "./rate-limit";
import { returnPath } from "./return-path";
import { createSession, destroySession } from "./session";

/** El panel es personal: Jorge y una segunda persona (ADR 0005). */
const MAX_USERS = 2;
const USERNAME = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const TOO_MANY = "Demasiados intentos. Espera 15 minutos y vuelve a probar.";

export type AuthState = { error: string } | null;

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const username = field(form, "username").trim().toLowerCase().slice(0, 64);
  if (!(await allowAttempt(username))) return { error: TOO_MANY };

  const { rows } = await panelDb().query<{ id: string; password_hash: string }>(
    "SELECT id, password_hash FROM personal.users WHERE username = $1",
    [username],
  );
  const user = rows[0] ?? null;
  const password = field(form, "password");
  if (
    !(await verifyPassword(
      password,
      user?.password_hash ?? null,
    ))
  ) {
    return { error: "El usuario o la contraseña no son correctos." };
  }

  if (needsRehash(user.password_hash)) {
    // Solo si sigue igual: no deshace un cambio de contraseña simultáneo.
    await panelDb().query(
      "UPDATE personal.users SET password_hash = $2 WHERE id = $1 AND password_hash = $3",
      [user.id, await hashPassword(password), user.password_hash],
    );
  }

  await createSession(user.id);
  redirect(returnPath(form.get("returnTo")));
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const setupCode = process.env.PANEL_SETUP_CODE;
  if (!setupCode) return { error: "El alta de cuentas está cerrada." };

  const username = field(form, "username").trim().toLowerCase().slice(0, 64);
  if (!(await allowAttempt("alta"))) return { error: TOO_MANY };
  if (!timingSafeEqual(digest(field(form, "code")), digest(setupCode))) {
    return { error: "El código de alta no es correcto." };
  }
  if (!USERNAME.test(username)) {
    return {
      error:
        "El usuario necesita entre 3 y 32 letras sin acentos, números, puntos o guiones.",
    };
  }
  const password = field(form, "password");
  if (!isAcceptablePassword(password)) {
    return {
      error: `La contraseña necesita al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
    };
  }

  const passwordHash = await hashPassword(password);
  // El cerrojo evita que dos altas simultáneas superen el máximo.
  const client = await panelDb().connect();
  let userId: string | undefined;
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('personal.users'))",
    );
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO personal.users (username, password_hash)
      SELECT $1, $2
      WHERE (SELECT COUNT(*) FROM personal.users) < $3
      ON CONFLICT (username) DO NOTHING
      RETURNING id`,
      [username, passwordHash, MAX_USERS],
    );
    userId = rows[0]?.id;
    if (userId) {
      await client.query(
        "INSERT INTO personal.profiles (user_id) VALUES ($1)",
        [userId],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  if (!userId) {
    return {
      error: `Ese usuario ya existe o ya hay ${MAX_USERS} cuentas creadas.`,
    };
  }

  await createSession(userId);
  redirect("/panel/perfil");
}

export async function signOut(): Promise<void> {
  await destroySession();
  redirect("/");
}
