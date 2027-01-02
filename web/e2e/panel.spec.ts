import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";

import { databaseUrl, setupCode } from "./environment.ts";

const CV = `EXPERIENCIA
Data Engineer en Empresa Ficticia (2023 – actualidad)
- Desarrollé pipelines en Python y SQL.
- Desplegué servicios con Docker y PostgreSQL.`;

const section = (page: Page, name: string) => page.locator("section", { has: page.getByRole("heading", { name }) });

/**
 * El panel admite dos cuentas y limita los intentos de acceso: sin esto, un
 * reintento no podría crear la suya y agotaría los intentos de la prueba siguiente.
 */
test.beforeEach(async () => {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  await client.query("DELETE FROM personal.users");
  await client.query("DELETE FROM personal.login_attempts");
  await client.end();
});

async function signUp(page: Page, username: string, password: string) {
  await page.goto("/panel/alta");
  await page.getByLabel("Código de alta").fill(setupCode);
  await page.getByLabel("Usuario").fill(username);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Tu perfil" })).toBeVisible();
}

test("sin sesión no se entra en el panel", async ({ page, request }) => {
  await page.goto("/panel/candidaturas");
  await expect(page).toHaveURL(/\/panel\/acceso/);
  expect((await request.post("/panel/ofertas", { data: [] })).status()).toBe(401);
  expect((await request.post("/panel/correo", { data: {} })).status()).toBe(401);
});

test("una cuenta con el hash anterior entra y se actualiza sola", async ({ page }) => {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(
      `WITH account AS (
        INSERT INTO personal.users (username, password_hash) VALUES ('cuenta-anterior', $1) RETURNING id
      )
      INSERT INTO personal.profiles (user_id) SELECT id FROM account`,
      ["scrypt$AAECAwQFBgcICQoLDA0ODw$E0qfSdq6FX-Nt1ez5pXLN3lP5AV3o5pn8zW9R1y4kek"],
    );
    // La segunda vez ya se comprueba contra el hash nuevo.
    for (let visit = 0; visit < 2; visit += 1) {
      await page.goto("/panel/acceso");
      await page.getByLabel("Usuario").fill("cuenta-anterior");
      await page.getByLabel("Contraseña").fill("correcta caballo batería");
      await page.getByRole("button", { name: "Entrar" }).click();
      await expect(page.getByRole("button", { name: "Salir" })).toBeVisible();
      const { rows } = await client.query("SELECT password_hash FROM personal.users");
      expect(rows[0].password_hash).toMatch(/^scrypt3\$/);
      await page.context().clearCookies();
    }
  } finally {
    await client.end();
  }
});

const openSection = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Apartados del perfil" }).getByRole("button", { name: new RegExp(`^${name}`) }).click();

test("del perfil a la candidatura, y del correo al tablero", async ({ page, request }, info) => {
  const username = `prueba-${info.project.name === "móvil" ? "movil" : "ordenador"}`;
  const password = `${crypto.randomUUID()}-prueba`;
  await signUp(page, username, password);

  await test.step("perfil y CV", async () => {
    const titles = page.getByRole("textbox", { name: "Puestos" });
    await titles.fill("Data Engineer");
    await titles.press("Enter");
    // Sin pulsar Intro también se guarda.
    await titles.fill("Software Engineer");
    for (const zone of ["Madrid", "Asturias", "Remoto desde España"]) {
      await page.getByLabel(zone, { exact: true }).check();
    }
    await page.getByRole("combobox", { name: "Experiencia que piden" }).selectOption("3");
    await page.getByRole("textbox", { name: "No quiero ver" }).fill("Orbital");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Perfil guardado.")).toBeVisible();

    await openSection(page, "CV");
    await page.getByRole("button", { name: "Prefiero pegar el texto" }).click();
    await page.getByLabel("Pega aquí el texto").fill(CV);
    await page.getByRole("button", { name: "Guardar CV" }).click();
    await expect(page.getByRole("radio", { name: /CV pegado como texto/ })).toBeChecked();

    // Un segundo CV pasa a estar en uso, y se puede volver al primero.
    await page.locator("input[type=file]").setInputFiles({ name: "cv-en.txt", mimeType: "text/plain", buffer: Buffer.from("SKILLS\nPhotoshop") });
    await page.getByRole("button", { name: "Guardar CV" }).click();
    await expect(page.getByRole("radio", { name: /cv-en/ })).toBeChecked();
    await page.getByRole("radio", { name: /CV pegado como texto/ }).click();
    await expect(page.getByRole("radio", { name: /CV pegado como texto/ })).toBeChecked();
    await page.reload();
    await openSection(page, "CV");
    await expect(page.getByRole("radio", { name: /CV pegado como texto/ })).toBeChecked();
  });

  await test.step("ofertas ordenadas y descartar una", async () => {
    await page.goto("/panel");
    const titles = section(page, "Ofertas para ti").locator(".offer-title");
    // Sin sénior; la que mejor encaja con el CV va primero.
    await expect(titles).toHaveText(["Software Engineer", "Data Engineer"]);
    await expect(page.getByText(/% de compatibilidad/).first()).toBeVisible();
    // Descartada en el perfil: no aparece ni entre las parecidas.
    await expect(page.getByText("Orbital")).toHaveCount(0);

    await page.getByRole("button", { name: "No me interesa Software Engineer en Costa Norte" }).click();
    await expect(titles).toHaveText(["Data Engineer"]);
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(titles).toHaveCount(2);

    await page.getByRole("button", { name: "No me interesa Software Engineer en Costa Norte" }).click();
    await page.getByRole("button", { name: "No ver más ofertas de Costa Norte" }).click();
    await expect(page.getByText("Ya no verás ofertas de Costa Norte")).toBeVisible();
    await page.goto("/panel/perfil");
    await page.getByRole("button", { name: "Quitar Costa Norte" }).click();
    await expect(page.getByRole("button", { name: "Quitar Orbital" })).toBeVisible();
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Perfil guardado.")).toBeVisible();
    await page.goto("/panel");
    await page.getByRole("button", { name: "Volver a mostrarlas" }).click();
    await expect(titles).toHaveCount(2);
  });

  await test.step("preparar y marcar como presentada", async () => {
    // «Me interesa» la guarda y se puede deshacer.
    const interested = page.getByRole("button", { name: "Me interesa Data Engineer en Faro Pagos", exact: true });
    // La que se ocultó antes ya cuenta como valorada.
    await interested.click();
    await expect(page.getByText("Has valorado 2 de 20 ofertas.")).toBeVisible();
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(page.getByText("Has valorado 1 de 20 ofertas.")).toBeVisible();
    await interested.click();
    await expect(page.getByText("Has valorado 2 de 20 ofertas.")).toBeVisible();
    await page.getByRole("link", { name: "Preparar solicitud" }).click();
    await expect(page.getByText("Guardada", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Ya la he presentado" }).click();
    await expect(page.getByText("Presentada", { exact: true })).toBeVisible();

    await page.goto("/panel");
    await expect(section(page, "Ofertas para ti").locator(".offer-title")).toHaveText(["Software Engineer"]);
  });

  let token: string | undefined;
  await test.step("un correo cambia el estado", async () => {
    await page.goto("/panel/perfil");
    await openSection(page, "Gmail");
    await page.getByRole("button", { name: "Conectar Gmail" }).click();
    const script = await page.getByLabel("Código del script").inputValue();
    token = /TOKEN = "(.+)"/.exec(script)?.[1];
    const message = (id: string, company: string, body: string, daysAgo = 0) => ({
      id,
      date: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString(),
      fromName: `${company} Hiring Team`,
      subject: `Your application to ${company}`,
      body,
    });
    const response = await request.post("/panel/correo", {
      headers: { authorization: `Bearer ${token}` },
      data: {
        messages: [
          message("a", "Faro Pagos", "We would like to invite you to an interview for the Data Engineer position."),
          message("b", "Otra Empresa", "Unfortunately we will not be moving forward with your application."),
          message("c", "Silencio", "Thank you for applying for the Data Analyst position.", 60),
        ],
      },
    });
    expect(await response.json()).toEqual({ recorded: 3 });

    await page.goto("/panel/candidaturas");
    await expect(page.getByLabel("Estado de Data Engineer en Faro Pagos")).toHaveValue("interview");
    // Un rechazo de una candidatura desconocida no se atribuye a ninguna.
    await expect(section(page, "Correos por revisar")).toContainText("Your application to Otra Empresa");
  });

  await test.step("dar por no respondida una candidatura antigua", async () => {
    await section(page, "Qué toca").getByRole("button", { name: "Pasar a «Sin respuesta»" }).click();
    await page.getByRole("button", { name: /Terminadas/ }).click();
    await expect(page.getByLabel(/^Estado de .+ en Silencio$/)).toHaveValue("silent");
  });

  await test.step("avisar de las ofertas nuevas", async () => {
    const news = (since: string, authorization: string) =>
      request.get(`/panel/correo/novedades?desde=${since}`, { headers: { authorization } });
    expect((await news("2026-01-01", "")).status()).toBe(401);

    const day = 24 * 60 * 60 * 1000;
    const since = new Date(Date.now() - 10 * day).toISOString();
    const { hasta, correo } = await (await news(since, `Bearer ${token}`)).json();
    // La presentada y la descartada no se vuelven a ofrecer.
    expect(correo.text).toContain("Software Engineer");
    expect(correo.text).not.toContain("Faro Pagos");
    expect((await (await news(hasta, `Bearer ${token}`)).json()).correo).toBeNull();
  });

  await test.step("traer las ofertas de las alertas de LinkedIn", async () => {
    const send = (authorization: string) =>
      request.post("/panel/correo/alertas", {
        headers: { authorization },
        data: {
          offers: [
            { id: "101", date: new Date().toISOString(), text: "Data Analyst\nPuerto Claro\nMadrid\n" },
            { id: "102", date: new Date().toISOString(), text: "AI Engineer\nLince\nEspaña\n" },
            // Ya está en el radar, con descripción.
            { id: "103", date: new Date().toISOString(), text: "Software Engineer\nCosta Norte\nGijón\n" },
          ],
        },
      });
    expect((await send("Bearer otro")).status()).toBe(401);
    expect(await (await send(`Bearer ${token}`)).json()).toEqual({ recorded: 3 });

    await page.goto("/panel");
    const alerts = section(page, "De tus alertas de LinkedIn");
    await expect(alerts.getByRole("listitem")).toHaveCount(2);
    await expect(alerts.getByRole("link", { name: /Data Analyst/ })).toHaveAttribute(
      "href", "https://www.linkedin.com/jobs/view/101/");
    await alerts.getByRole("button", { name: "Guardar Data Analyst en Puerto Claro" }).click();
    await expect(alerts.getByRole("listitem")).toHaveCount(1);

    await page.goto("/panel/candidaturas");
    await expect(page.getByLabel("Estado de Data Analyst en Puerto Claro")).toHaveValue("saved");
  });

  await test.step("recordar el siguiente paso", async () => {
    await page.getByRole("button", { name: /En marcha/ }).click();
    const card = page.locator("li[id^=candidatura]").filter({ hasText: "Faro Pagos" });
    await card.getByText("Notas e historial").click();
    await card.getByLabel("Siguiente paso").fill("Entrevista técnica");
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
    await card.getByLabel(/Cuándo/).fill(today);
    await card.getByRole("button", { name: "Guardar notas" }).click();
    await expect(section(page, "Qué toca")).toContainText("Hoy: Entrevista técnica");
  });

  await test.step("accesibilidad y ancho", async () => {
    const { checkPage } = await import("./accessibility.ts");
    for (const path of ["/panel", "/panel/candidaturas", "/panel/perfil", "/panel/oferta?source=prueba&job=3"]) {
      await page.goto(path);
      await checkPage(page);
    }
  });

  await page.getByRole("button", { name: "Salir" }).click();
  // Navegar antes de que responda cancelaría la salida.
  await expect(page.getByRole("button", { name: "Salir" })).toBeHidden();
  await page.goto("/panel/oferta?source=prueba&job=3");
  await expect(page).toHaveURL(/\/panel\/acceso/);
  // El enlace de un aviso lleva a su oferta después de entrar.
  await page.getByLabel("Usuario").fill(username);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/panel\/oferta\?source=prueba&job=3/);

  await test.step("cambiar la contraseña, llevarse los datos y borrar la cuenta", async () => {
    const newPassword = `${crypto.randomUUID()}-nueva`;
    await page.goto("/panel/perfil");
    await openSection(page, "Cuenta");
    await page.getByLabel("Contraseña actual").fill("no es esta");
    await page.getByLabel("Contraseña nueva").fill(newPassword);
    await page.getByRole("button", { name: "Cambiar contraseña" }).click();
    await expect(page.getByText("La contraseña actual no es correcta.")).toBeVisible();
    await page.getByLabel("Contraseña actual").fill(password);
    await page.getByLabel("Contraseña nueva").fill(newPassword);
    await page.getByRole("button", { name: "Cambiar contraseña" }).click();
    await expect(page.getByText("Contraseña cambiada.")).toBeVisible();

    const data = await (await page.request.get("/panel/datos")).json();
    expect(data.applications).toHaveLength(3);
    expect(JSON.stringify(data)).not.toMatch(/password|token|scrypt/i);

    await page.getByRole("button", { name: "Borrar mi cuenta" }).click();
    await page.getByLabel("Tu contraseña").fill(newPassword);
    await page.getByRole("button", { name: "Borrar para siempre" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Ofertas de datos, IA y software" })).toBeVisible();
    await page.goto("/panel");
    await expect(page).toHaveURL(/\/panel\/acceso/);
  });
});
