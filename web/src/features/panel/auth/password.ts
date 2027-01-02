import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 200;

// Mínimo de OWASP para scrypt con 32 MiB: tres pasadas.
const COST = { N: 2 ** 15, r: 8 };
const PASSES = 3;
/** Pasadas de los hashes `scrypt$…`, anteriores a `scrypt3$…`. */
const LEGACY_PASSES = 1;
const SCHEME = "scrypt3";
const LEGACY_SCHEME = "scrypt";
const KEY_LENGTH = 32;
const MAX_MEMORY = 64 * 1024 * 1024;

function derive(password: string, salt: Buffer, p = PASSES): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.slice(0, MAX_PASSWORD_LENGTH).normalize("NFKC"),
      salt,
      KEY_LENGTH,
      { ...COST, p, maxmem: MAX_MEMORY },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

export function isAcceptablePassword(password: string): boolean {
  return (
    password.length >= MIN_PASSWORD_LENGTH &&
    password.length <= MAX_PASSWORD_LENGTH
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `${SCHEME}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

/** El hash es anterior a las tres pasadas: se sustituye al entrar. */
export const needsRehash = (stored: string): boolean =>
  !stored.startsWith(`${SCHEME}$`);

/**
 * Con `stored` null hace el mismo trabajo y devuelve false: el tiempo de
 * respuesta no revela si el usuario existe.
 */
export async function verifyPassword(
  password: string,
  stored: string | null,
): Promise<boolean> {
  const [scheme, salt, key] = (stored ?? "").split("$");
  const legacy = scheme === LEGACY_SCHEME;
  const valid =
    (legacy || scheme === SCHEME) && Boolean(salt) && Boolean(key);
  const expected = valid ? Buffer.from(key, "base64url") : randomBytes(KEY_LENGTH);
  const saltBytes = valid ? Buffer.from(salt, "base64url") : randomBytes(16);
  const actual = await derive(password, saltBytes, legacy ? LEGACY_PASSES : PASSES);
  // Completa las pasadas que faltan, para tardar lo mismo que con un hash nuevo.
  if (legacy) await derive(password, saltBytes, PASSES - LEGACY_PASSES);
  return (
    expected.length === actual.length &&
    timingSafeEqual(expected, actual) &&
    valid
  );
}
