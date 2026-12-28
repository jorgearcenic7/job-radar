import { test } from "@playwright/test";

import { checkPage } from "./accessibility.ts";

for (const path of ["/", "/oferta?source=prueba&job=1", "/empresa?nombre=Faro+Pagos", "/ats", "/panel/acceso"]) {
  test(`${path} es accesible y cabe en la pantalla`, async ({ page }) => {
    await page.goto(path);
    await checkPage(page);
  });
}
