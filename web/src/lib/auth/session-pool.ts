import { Pool } from "pg";

export function createSessionPool(connectionString: string): Pool {
  return new Pool({
    connectionString,
    max: 2,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    query_timeout: 5000,
    statement_timeout: 5000,
  }).on("error", () => {
    // pg retira el cliente inactivo. El mensaje y el cliente pueden contener datos sensibles.
    console.error("auth_session_pool_idle_error");
  });
}
