/*
Ejecuta `pdfjs-text-items.mjs` en otro proceso de Node para simular un navegador sin
`Promise.withResolvers`: hay que borrar la API antes de cargar PDF.js, y en el proceso de las
pruebas ya está cargado.
*/
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const runner = fileURLToPath(
  new URL("./pdfjs-text-items.mjs", import.meta.url),
);

export type PdfjsProcessResult =
  | {
      pageCount: number;
      pages: { pageNumber: number; items: { str: string }[] }[];
      error?: undefined;
    }
  | { error: { name: string; message: string } };

/**
 * Raw PDF.js text items of every page, or the error PDF.js raised. `environment` simulates a
 * browser without `Promise.withResolvers`, with or without the app's polyfill.
 */
export function extractPdfTextItems(
  bytes: Uint8Array,
  options: object,
  environment: {
    withoutPromiseWithResolvers?: boolean;
    installPolyfill?: boolean;
  } = {},
): PdfjsProcessResult {
  const env = { ...process.env };
  if (environment.withoutPromiseWithResolvers) {
    env.PDFJS_WITHOUT_PROMISE_WITH_RESOLVERS = "1";
  }
  if (environment.installPolyfill) env.PDFJS_INSTALL_POLYFILL = "1";
  const output = execFileSync(
    process.execPath,
    [runner, JSON.stringify(options)],
    {
      input: Buffer.from(bytes),
      env,
      // El resultado va por stdout; los avisos de Node, por stderr.
      stdio: ["pipe", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  return JSON.parse(output.toString("utf8"));
}
