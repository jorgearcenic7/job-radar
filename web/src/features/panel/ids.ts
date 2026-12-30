const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** PostgreSQL rechaza con un error lo que no es un UUID: se comprueba antes. */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}
