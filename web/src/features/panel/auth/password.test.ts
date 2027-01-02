import assert from "node:assert/strict";
import { test } from "node:test";

import {
  hashPassword,
  isAcceptablePassword,
  needsRehash,
  verifyPassword,
} from "./password.ts";

test("solo acepta la contraseña original", async () => {
  const stored = await hashPassword("correcta caballo batería");

  assert.equal(await verifyPassword("correcta caballo batería", stored), true);
  assert.equal(await verifyPassword("correcta caballo bateria", stored), false);
});

// Creado con la versión anterior, de una sola pasada.
const LEGACY =
  "scrypt$AAECAwQFBgcICQoLDA0ODw$E0qfSdq6FX-Nt1ez5pXLN3lP5AV3o5pn8zW9R1y4kek";

test("acepta los hashes anteriores y pide actualizarlos", async () => {
  assert.equal(await verifyPassword("correcta caballo batería", LEGACY), true);
  assert.equal(await verifyPassword("otra contraseña", LEGACY), false);
  assert.equal(needsRehash(LEGACY), true);
  assert.equal(needsRehash(await hashPassword("x")), false);
});

test("dos hashes de la misma contraseña son distintos", async () => {
  const [a, b] = await Promise.all([hashPassword("x"), hashPassword("x")]);
  assert.notEqual(a, b);
});

test("rechaza usuarios inexistentes y hashes dañados", async () => {
  for (const stored of [null, "", "scrypt$abc", "md5$abc$def", "scrypt$$", "scrypt3$$"]) {
    assert.equal(await verifyPassword("cualquiera", stored), false);
  }
});

test("exige una longitud mínima y acota la máxima", () => {
  assert.equal(isAcceptablePassword("corta"), false);
  assert.equal(isAcceptablePassword("doce-letras!"), true);
  assert.equal(isAcceptablePassword("x".repeat(201)), false);
});
