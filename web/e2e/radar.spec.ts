import { expect, test } from "@playwright/test";

const offers = (page: import("@playwright/test").Page) => page.locator(".offer-title");

test("filtra al tocar y vuelve atrás", async ({ page }) => {
  await page.goto("/");
  await expect(offers(page)).toHaveCount(4);
  await expect(page.getByText("2 vacantes")).toBeVisible();

  await page.getByText("Asturias", { exact: true }).click();
  await expect(page).toHaveURL(/country=zone%3Aasturias/);
  await expect(offers(page)).toHaveText(["Software Engineer"]);

  await page.goBack();
  await expect(offers(page)).toHaveCount(4);

  await page.getByRole("button", { name: "Filtros" }).click();
  await page.getByLabel(/Hasta 3 años/).click();
  await expect(offers(page)).toHaveCount(3);
  await page.getByRole("searchbox", { name: /Buscar por puesto/ }).fill("ingeniero software gijon");
  await page.keyboard.press("Enter");
  await expect(offers(page)).toHaveText(["Software Engineer"]);
  await expect(page.getByRole("button", { name: "Filtros (1)" })).toBeVisible();

  await page.getByRole("link", { name: "Quitar los filtros" }).click();
  await expect(offers(page)).toHaveCount(4);
});

test("los filtros muestran la mano al pasar el ratón", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Filtros/ }).click();
  const cursors = await page
    .locator(".chip, .chip input, form button, form select")
    .evaluateAll((items) => items.map((item) => getComputedStyle(item).cursor));
  expect(new Set(cursors)).toEqual(new Set(["pointer"]));
});

test("volver de una oferta conserva los filtros", async ({ page }) => {
  await page.goto("/?country=zone:asturias");
  await page.getByRole("link", { name: "Software Engineer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Software Engineer" })).toBeVisible();
  await page.getByRole("link", { name: "Volver" }).click();
  await expect(page).toHaveURL(/country=zone/);
  await expect(offers(page)).toHaveText(["Software Engineer"]);

  // Entrando directamente no hay lista a la que volver.
  await page.goto("/oferta?source=prueba&job=1");
  await page.getByRole("link", { name: "Volver" }).click();
  await expect(offers(page)).toHaveCount(4);
});

test("cada oferta se lee en su ficha", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Data Engineer", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Data Engineer");
  const requested = page.getByRole("complementary");
  await expect(requested).toContainText("Necesario");
  await expect(requested).toContainText("Apache Airflow");
  await expect(page.getByRole("listitem").filter({ hasText: "Python and SQL" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver en la web de la empresa" })).toHaveAttribute(
    "href",
    "https://example.com/ofertas/1",
  );

  await page.getByRole("link", { name: "Comparar con mi CV" }).click();
  await expect(page.getByLabel("Descripción de la oferta")).toHaveValue(/Python and SQL/);
});

test("cita la bolsa de la que llega una oferta", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "vía Himalayas" })).toHaveAttribute(
    "href",
    "https://himalayas.app",
  );
});

test("una oferta que no existe lo dice y ofrece volver", async ({ page }) => {
  await page.goto("/oferta?source=prueba&job=999");
  await expect(page.getByRole("heading", { name: "Aquí no hay nada" })).toBeVisible();
  await page.getByRole("link", { name: "Ver las ofertas" }).click();
  await expect(offers(page)).toHaveCount(4);
});

test("analiza un CV sin sesión y sin enviarlo", async ({ page, isMobile }) => {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") sent.push(request.url());
  });
  await page.goto("/ats?source=prueba&job=1");
  // Ollama solo existe en un ordenador.
  await expect(page.getByLabel("Revisión avanzada con Ollama")).toBeVisible({ visible: !isMobile });
  await page.getByLabel("O pega el texto del CV").fill(
    "EXPERIENCIA\nData Engineer en Empresa Ficticia (2023 – actualidad)\n- Pipelines en Python y SQL.",
  );
  await page.getByRole("button", { name: "Analizar compatibilidad" }).click();
  await expect(page.getByRole("heading", { name: "Compatibilidad" })).toBeVisible();
  await expect(page.getByText(/^\d+%$/)).toBeInViewport();
  expect(sent).toEqual([]);
});

test("la empresa de una oferta tiene su ficha", async ({ page }) => {
  await page.goto("/oferta?source=prueba&job=1");
  await page.getByRole("link", { name: "Faro Pagos" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Faro Pagos");
  const section = (name: string) => page.getByRole("region", { name, exact: true });
  await expect(section("Qué es")).toContainText("empresa española de pagos en línea");
  await expect(section("Qué es")).toContainText("Empleados en 2025340");
  await expect(section("Qué es")).toContainText("Madrid");
  await expect(section("Sueldos")).toContainText("32.000 € - 40.000 €");
  await expect(section("Beneficios").getByRole("listitem")).toHaveText(["25 días de vacaciones", "Seguro médico"]);
  await expect(section("Opiniones").getByRole("link")).toHaveCount(3);

  // Sin datos públicos ni sueldos lo dice, en vez de dejar huecos.
  await page.goto("/empresa?nombre=Costa+Norte");
  await expect(section("Qué es")).toContainText("No hay una descripción pública fiable");
  await expect(section("Sueldos")).toContainText("No ha publicado el sueldo");

  await page.goto("/empresa?nombre=No+existe");
  await expect(page.getByRole("heading", { name: "Aquí no hay nada" })).toBeVisible();
});
