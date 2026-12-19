/*
Guarda de privacidad: el CV se lee en el navegador y no sale de él. Si el código de importación
empieza a usar red, almacenamiento o registros, esta prueba falla y obliga a revisar el cambio.
La CSP de la web (`default-src 'self'`) bloquea además cualquier envío a otro origen.
*/
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith(".test.ts")
      ? [path]
      : [];
  });
}

const forbidden: [name: string, pattern: RegExp][] = [
  ["fetch", /\bfetch\s*\(/],
  ["XMLHttpRequest", /\bXMLHttpRequest\b/],
  ["sendBeacon", /\bsendBeacon\b/],
  ["WebSocket", /\bWebSocket\b/],
  ["EventSource", /\bEventSource\b/],
  ["localStorage", /\blocalStorage\b/],
  ["sessionStorage", /\bsessionStorage\b/],
  ["indexedDB", /\bindexedDB\b/],
  ["caches", /\bcaches\./],
  ["cookie", /\bdocument\.cookie\b/],
  ["console", /\bconsole\./],
  ["server action", /["']use server["']/],
];

describe("CV import privacy", () => {
  const files = sourceFiles(root);

  it("has source files to check", () => {
    assert.ok(files.length > 10);
  });

  for (const [name, pattern] of forbidden) {
    it(`never uses ${name}`, () => {
      const offenders = files
        .filter((file) => pattern.test(readFileSync(file, "utf8")))
        .map((file) => relative(root, file));
      assert.deepEqual(offenders, []);
    });
  }
});
