import { defineConfig, devices } from "@playwright/test";

import { databaseUrl, setupCode } from "./e2e/environment.ts";

const port = 3100;
const wikidataPort = 3101;

/*
Recorridos completos contra el build de producción y un PostgreSQL desechable.
Usan el Chrome instalado: no hace falta descargar un navegador.
*/
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/prepare-database.ts",
  // Comparten base de datos y cuentas.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    channel: "chrome",
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "ordenador", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "móvil", use: { ...devices["Pixel 7"], channel: "chrome" } },
  ],
  webServer: [
    {
      command: "node e2e/fake-wikidata.ts",
      port: wikidataPort,
      env: { PORT: String(wikidataPort) },
    },
    {
      command: `npx next start -p ${port}`,
      url: `http://localhost:${port}/ats`,
      reuseExistingServer: false,
      env: {
        WEB_DATABASE_URL: databaseUrl,
        APP_DATABASE_URL: databaseUrl,
        PANEL_SETUP_CODE: setupCode,
        WIKIDATA_API_URL: `http://localhost:${wikidataPort}`,
      },
    },
  ],
});
