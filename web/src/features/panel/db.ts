import "server-only";
import { Pool } from "pg";

/**
 * Conexión de escritura del panel, con un rol distinto del que usa el radar
 * público. Sin `APP_DATABASE_URL` el panel no existe y la web pública sigue
 * igual (ADR 0005).
 */
const connectionString = process.env.APP_DATABASE_URL;

const globalForDb = globalThis as unknown as { panelPool: Pool | undefined };

export const isPanelConfigured = Boolean(connectionString);

export function panelDb(): Pool {
  if (!connectionString) throw new Error("APP_DATABASE_URL is not configured");

  globalForDb.panelPool ??= new Pool({
    connectionString,
    max: 3,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
    query_timeout: 10_000,
    statement_timeout: 10_000,
  });
  return globalForDb.panelPool;
}
