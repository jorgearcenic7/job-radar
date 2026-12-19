/*
Utilidades de prueba del analizador ATS sobre `node:test`.

Las pruebas proceden de JobRadar ATS, escritas con Jest. Para conservar sus
cuerpos sin cambios, aquí se ofrecen las pocas piezas que `node:assert` no trae:
tablas de casos con el mismo formato de títulos que `it.each`, la igualdad de
`toEqual` (ignora las propiedades `undefined` y no compara clases), las
comparaciones parciales de `toMatchObject`, `toContain` y `toContainEqual`, y
los comparadores `objectContaining`, `arrayContaining` y `stringMatching`.
*/
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inspect } from "node:util";

type Row = readonly unknown[];

// Como en Jest, una fila que no es un array es el único argumento del caso.
const argsOf = (row: unknown): Row => (Array.isArray(row) ? row : [row]);

function formatTitle(title: string, args: Row, index: number): string {
  let next = 0;
  return title.replace(/%([sdipjo#%])/g, (match, flag: string) => {
    if (flag === "%") return "%";
    if (flag === "#") return String(index);
    if (next >= args.length) return match;
    const value = args[next++];
    if (flag === "d" || flag === "i") return String(Number(value));
    if (flag === "s" && typeof value === "string") return value;
    if (flag === "j") return JSON.stringify(value);
    return inspect(value, { depth: 3, breakLength: Infinity });
  });
}

/*
Mismas sobrecargas que `@types/jest`: con filas que son arrays, cada elemento es
un argumento y `[unknown]` hace que TypeScript las infiera como tuplas; con
filas de otro tipo, la fila es el único argumento.
*/
type CaseTable = {
  <T extends readonly unknown[] | [unknown]>(
    table: readonly T[],
  ): (title: string, run: (...args: T) => unknown) => void;
  <T>(table: readonly T[]): (title: string, run: (arg: T) => unknown) => void;
};

function caseTable(
  register: (title: string, body: () => Promise<void>) => void,
): CaseTable {
  return ((table: readonly unknown[]) =>
    (title: string, run: (...args: unknown[]) => unknown) => {
      table.forEach((row, index) => {
        const args = argsOf(row);
        register(formatTitle(title, args, index), async () => {
          await run(...args);
        });
      });
    }) as CaseTable;
}

/** Equivale a `it.each(tabla)(título, prueba)` de Jest. */
export const itEach = caseTable((title, body) => {
  it(title, body);
});

/** Equivale a `describe.each(tabla)(título, bloque)` de Jest. */
export const describeEach = caseTable((title, body) => {
  // Un bloque `describe` registra pruebas de forma síncrona.
  describe(title, () => void body());
});

// Comparador que decide por sí mismo si un valor coincide.
class Asymmetric {
  readonly description: string;
  readonly test: (actual: unknown) => boolean;

  constructor(description: string, test: (actual: unknown) => boolean) {
    this.description = description;
    this.test = test;
  }

  [inspect.custom]() {
    return this.description;
  }
}

/** Equivale a `expect.objectContaining`. */
export const objectContaining = (expected: object) =>
  new Asymmetric(`objectContaining(${inspect(expected)})`, (actual) =>
    matches(actual, expected, "partial"),
  );

/** Equivale a `expect.arrayContaining`. */
export const arrayContaining = (expected: readonly unknown[]) =>
  new Asymmetric(
    `arrayContaining(${inspect(expected)})`,
    (actual) =>
      Array.isArray(actual) &&
      expected.every((item) =>
        actual.some((value) => matches(value, item, "equal")),
      ),
  );

/** Equivale a `expect.stringMatching`. */
export const stringMatching = (expected: RegExp | string) =>
  new Asymmetric(
    `stringMatching(${inspect(expected)})`,
    (actual) =>
      typeof actual === "string" &&
      (typeof expected === "string"
        ? actual.includes(expected)
        : expected.test(actual)),
  );

const primitiveTypes = new Map<unknown, string>([
  [String, "string"],
  [Number, "number"],
  [Boolean, "boolean"],
  [BigInt, "bigint"],
  [Symbol, "symbol"],
  [Function, "function"],
]);

/** Equivale a `expect.any`: como en Jest, un primitivo coincide con su tipo. */
export const any = (expected: abstract new (...args: never[]) => unknown) =>
  new Asymmetric(
    `any(${expected.name})`,
    (actual) =>
      typeof actual === primitiveTypes.get(expected) ||
      (expected === Object
        ? typeof actual === "object" && actual !== null
        : actual instanceof expected),
  );

/*
`equal` sigue a `toEqual`: mismas claves, salvo las que valen `undefined`.
`partial` sigue a `toMatchObject`: basta con las claves esperadas, y los arrays
deben tener la misma longitud.
*/
function matches(
  actual: unknown,
  expected: unknown,
  mode: "equal" | "partial",
): boolean {
  if (expected instanceof Asymmetric) return expected.test(actual);
  if (Object.is(actual, expected)) return true;
  if (expected instanceof RegExp || expected instanceof Date) {
    return (
      actual instanceof expected.constructor &&
      String(actual) === String(expected)
    );
  }
  if (typeof expected !== "object" || expected === null) return false;
  if (typeof actual !== "object" || actual === null) return false;
  if (Array.isArray(expected) !== Array.isArray(actual)) return false;
  if (Array.isArray(expected)) {
    const values = actual as unknown[];
    return (
      values.length === expected.length &&
      expected.every((item, index) => matches(values[index], item, mode))
    );
  }
  if (expected instanceof Set || expected instanceof Map) {
    return matches([...(actual as Iterable<unknown>)], [...expected], "equal");
  }
  const actualRecord = actual as Record<string, unknown>;
  const expectedRecord = expected as Record<string, unknown>;
  const definedKeys = (record: Record<string, unknown>) =>
    Object.keys(record).filter((key) => record[key] !== undefined);
  if (mode === "equal") {
    const actualKeys = definedKeys(actualRecord);
    const expectedKeys = definedKeys(expectedRecord);
    if (actualKeys.length !== expectedKeys.length) return false;
    return expectedKeys.every((key) =>
      matches(actualRecord[key], expectedRecord[key], mode),
    );
  }
  return Object.keys(expectedRecord).every(
    (key) =>
      key in actualRecord &&
      matches(actualRecord[key], expectedRecord[key], mode),
  );
}

const show = (value: unknown) => inspect(value, { depth: 6 });

/** Equivale a `expect(actual).toEqual(expected)`. */
export function assertEqual(actual: unknown, expected: unknown): void {
  if (!matches(actual, expected, "equal")) {
    assert.fail(
      `Los valores no son iguales.\nRecibido: ${show(actual)}\nEsperado: ${show(expected)}`,
    );
  }
}

/** Equivale a `expect(actual).not.toEqual(expected)`. */
export function assertNotEqual(actual: unknown, expected: unknown): void {
  if (matches(actual, expected, "equal")) {
    assert.fail(`Se esperaba un valor distinto de ${show(expected)}`);
  }
}

/** Equivale a `expect(actual).toMatchObject(expected)`. */
export function assertMatchObject(actual: unknown, expected: unknown): void {
  if (!matches(actual, expected, "partial")) {
    assert.fail(
      `No coincide con el objeto esperado.\nRecibido: ${show(actual)}\nEsperado: ${show(expected)}`,
    );
  }
}

// Como `expect`, acepta cualquier valor y falla si no es un texto ni un array.
function includes(actual: unknown, expected: unknown): boolean {
  if (typeof actual === "string") return actual.includes(String(expected));
  if (Array.isArray(actual)) return actual.includes(expected);
  return assert.fail(`${show(actual)} no es un texto ni un array`);
}

/** Texto que contiene un fragmento, o array que contiene un elemento (`===`). */
export function assertIncludes(actual: unknown, expected: unknown): void {
  if (!includes(actual, expected)) {
    assert.fail(`${show(actual)} no contiene ${show(expected)}`);
  }
}

export function assertNotIncludes(actual: unknown, expected: unknown): void {
  if (includes(actual, expected)) {
    assert.fail(`${show(actual)} contiene ${show(expected)}`);
  }
}

/** Equivale a `expect(actual).toContainEqual(expected)`. */
export function assertContainsEqual(actual: unknown, expected: unknown): void {
  if (
    !Array.isArray(actual) ||
    !actual.some((item) => matches(item, expected, "equal"))
  ) {
    assert.fail(
      `${show(actual)} no contiene un elemento igual a ${show(expected)}`,
    );
  }
}

function assertNumber(actual: unknown): asserts actual is number | bigint {
  if (typeof actual !== "number" && typeof actual !== "bigint") {
    assert.fail(`${show(actual)} no es un número`);
  }
}

/** Equivale a `expect(actual).toBeGreaterThan(expected)`. */
export function assertGreaterThan(actual: unknown, expected: number): void {
  assertNumber(actual);
  assert.ok(actual > expected, `${actual} no es mayor que ${expected}`);
}

/** Equivale a `expect(actual).toBeLessThan(expected)`. */
export function assertLessThan(actual: unknown, expected: number): void {
  assertNumber(actual);
  assert.ok(actual < expected, `${actual} no es menor que ${expected}`);
}

/** Equivale a `expect(actual).toMatch(regexp)`: falla si no es un texto. */
export function assertMatches(actual: unknown, expected: RegExp): void {
  if (typeof actual !== "string") assert.fail(`${show(actual)} no es un texto`);
  assert.match(actual, expected);
}

/** Equivale a `expect(actual).not.toMatch(regexp)`. */
export function assertNotMatches(actual: unknown, expected: RegExp): void {
  if (typeof actual !== "string") assert.fail(`${show(actual)} no es un texto`);
  assert.doesNotMatch(actual, expected);
}
