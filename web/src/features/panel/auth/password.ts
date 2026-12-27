import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 200;

// Parámetros de OWASP para scrypt: 32 MiB y ~100 ms por intento.
const COST = { N: 2 ** 15, r: 8, p: 1 };
const KEY_LENGTH = 32;
const MAX_MEMORY = 64 * 1024 * 1024;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize("NFKC"),
      salt,
      KEY_LENGTH,
      { ...COST, maxmem: MAX_MEMORY },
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
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

/**
 * Con `stored` null hace el mismo trabajo y devuelve false: el tiempo de
 * respuesta no revela si el usuario existe.
 */
export async function verifyPassword(
  password: string,
  stored: string | null,
): Promise<boolean> {
  const [scheme, salt, key] = (stored ?? "").split("$");
  const valid = scheme === "scrypt" && Boolean(salt) && Boolean(key);
  const expected = valid ? Buffer.from(key, "base64url") : randomBytes(KEY_LENGTH);
  const actual = await derive(
    password.slice(0, MAX_PASSWORD_LENGTH),
    valid ? Buffer.from(salt, "base64url") : randomBytes(16),
  );
  return (
    expected.length === actual.length &&
    timingSafeEqual(expected, actual) &&
    valid
  );
}
