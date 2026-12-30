/** Base desechable: se vacía en cada ejecución. */
export const databaseUrl =
  process.env.E2E_DATABASE_URL ?? "postgresql://test:test@localhost:5432/job_radar_e2e";
export const setupCode = "codigo-de-pruebas";
