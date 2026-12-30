import { expect, type Page } from "@playwright/test";
import { createRequire } from "node:module";

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

/** Sin incidencias de axe y sin desplazamiento horizontal. */
export async function checkPage(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${page.url()} se sale por los lados`).toBe(0);

  // La CSP impide añadir la etiqueta <script>; evaluate no pasa por ella.
  const { readFile } = await import("node:fs/promises");
  await page.evaluate(await readFile(axePath, "utf8"));
  const violations = await page.evaluate(async () => {
    const { axe } = window as unknown as { axe: typeof import("axe-core") };
    const result = await axe.run(
      { exclude: ["iframe"] },
      { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] },
    );
    return result.violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(", ")}`);
  });
  expect(violations, page.url()).toEqual([]);
}
