import assert from "node:assert/strict";
import { test } from "node:test";

import { findUngrounded, isQuoted } from "./grounding.ts";
import { completeJson, listLocalModels, streamText, type Prompt } from "./local-model.ts";
import { interviewPrompt, readInterview, readRewrites, textPrompt } from "./tasks.ts";

const CV = `Marta Ejemplo
EXPERIENCIA
Data Engineer en Empresa Ficticia (2023 – actualidad)
- Desarrollé pipelines en Python que cargan 3 millones de filas al día.
- Escribí modelos SQL para el equipo de negocio.`;
const offer = {
  company: "Faro",
  title: "Data Engineer",
  description: `Requirements\n- Python and SQL\n- Kafka\n${"Relleno. ".repeat(2_000)}`,
};
const input = { cvText: CV, offer };
const signal = new AbortController().signal;
const prompt: Prompt = { instructions: "i", data: "d", limits: { context: 10, output: 5 } };

test("solo ofrece modelos de conversación instalados en el equipo", async () => {
  const models = await listLocalModels(signal, async (url, options) => {
    assert.equal(String(url), "http://127.0.0.1:11434/api/tags");
    assert.equal(options?.method, "GET");
    assert.equal(options?.credentials, "omit");
    return Response.json({
      models: [
        { name: "gemma:latest" },
        { name: "gpt-oss:120b-cloud" },
        { name: "otro:latest", remote_host: "https://ollama.com" },
        { name: "nomic-embed-text:latest" },
        { name: "qwen3:4b-instruct" },
        {},
      ],
    });
  });
  assert.deepEqual(models, ["qwen3:4b-instruct", "gemma:latest"]);
});

test("une la respuesta aunque los trozos corten una línea o un carácter", async () => {
  const bytes = new TextEncoder().encode(
    '{"message":{"content":"Añad"}}\n{"message":{"content":"í SQL"}}\n{"done":true}',
  );
  const seen: string[] = [];
  const text = await streamText(
    "m",
    prompt,
    (value) => seen.push(value),
    signal,
    async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
            controller.close();
          },
        }),
      ),
  );
  assert.equal(text, "Añadí SQL");
  assert.deepEqual(seen, ["Añad", "Añadí SQL"]);
});

test("una lista cortada o que no es JSON es un error, no un resultado", async () => {
  for (const reply of [
    { done_reason: "length", message: { content: "{}" } },
    { message: { content: "hola" } },
    {},
  ]) {
    await assert.rejects(completeJson("m", prompt, {}, signal, async () => Response.json(reply)));
  }
});

test("la entrada cabe en el contexto y conserva lo que pide la oferta", () => {
  const { data, limits } = textPrompt("letter", { ...input, cvText: CV.repeat(100) });
  assert.ok(data.length / 4 + limits.output < limits.context);
  assert.deepEqual(JSON.parse(data).required.slice(0, 3), ["Python", "SQL", "Apache Kafka"]);
  assert.ok(!("cv" in JSON.parse(textPrompt("summary", input).data)));
  assert.equal(JSON.parse(interviewPrompt(input).data).position, "Data Engineer");
});

test("señala cifras y tecnologías que no están en el CV", () => {
  assert.deepEqual(
    findUngrounded("Trabajo con Python, SQL y Kubernetes. Cargo 3 millones y ahorré un 40 %.", CV),
    { numbers: ["40"], skills: ["Kubernetes"] },
  );
  assert.deepEqual(findUngrounded("Piden 2 años.", CV, "2+ years"), { numbers: [], skills: [] });
});

test("una cita debe estar en el CV tal cual", () => {
  assert.ok(isQuoted("escribí modelos SQL  para el equipo de negocio.", CV));
  assert.ok(isQuoted("- Escribí modelos SQL", CV));
  assert.ok(!isQuoted("Escribí modelos NoSQL", CV));
  assert.ok(!isQuoted("SQL", CV));
});

test("una pregunta sin respaldo literal se queda sin apoyo", () => {
  assert.deepEqual(
    readInterview(
      {
        questions: [
          { question: " ¿Cómo diseñas un pipeline? ", evidence: "Desarrollé pipelines en Python" },
          { question: "¿Qué sabes de Kafka?", evidence: "Llevé Kafka en producción" },
          { question: "", evidence: "" },
          { question: 3 },
        ],
      },
      CV,
    ),
    [
      { question: "¿Cómo diseñas un pipeline?", evidence: "Desarrollé pipelines en Python" },
      { question: "¿Qué sabes de Kafka?", evidence: null },
    ],
  );
  assert.deepEqual(readInterview("texto", CV), []);
});

test("descarta cambios del CV que inventan o parten de una frase inexistente", () => {
  const original = "Escribí modelos SQL para el equipo de negocio.";
  assert.deepEqual(
    readRewrites(
      {
        changes: [
          { original, suggestion: "Diseñé modelos de datos en SQL para negocio." },
          { original, suggestion: "Diseñé modelos SQL y Kafka para negocio." },
          { original, suggestion: "Escribí 25 modelos SQL para negocio." },
          { original, suggestion: original },
          { original: "Lideré un equipo de cinco personas.", suggestion: "Lideré." },
        ],
      },
      CV,
    ),
    [{ original, suggestion: "Diseñé modelos de datos en SQL para negocio." }],
  );
});
