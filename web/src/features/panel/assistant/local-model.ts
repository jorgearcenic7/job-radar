import { OllamaError, requestOllama } from "../../ats/review/generative/ollama.ts";

/*
Modelos de Ollama para el asistente. La revisión ATS usa uno fijo porque está
evaluada con él (ADR 0004); aquí la persona siempre revisa el texto, así que
puede elegir cualquiera de los que tenga instalados.
*/
const PREFERRED = "qwen3:4b-instruct";
const KEEP_ALIVE = "5m";
const EMBEDDING = /embed|bge|minilm|e5/i;

type InstalledModel = {
  name?: unknown;
  remote_host?: unknown;
  remote_model?: unknown;
};

/** Un modelo en la nube de Ollama sacaría el CV del equipo: no se ofrece. */
const isLocalChat = (model: InstalledModel): model is { name: string } =>
  typeof model.name === "string" &&
  !model.remote_host &&
  !model.remote_model &&
  !/[:-]cloud$/.test(model.name) &&
  !EMBEDDING.test(model.name);

export async function listLocalModels(
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<string[]> {
  const response = await requestOllama("/api/tags", null, signal, fetcher);
  const { models } = (await response.json()) as { models?: InstalledModel[] };
  return (models ?? [])
    .filter(isLocalChat)
    .map(({ name }) => name)
    .sort((a, b) => Number(b === PREFERRED) - Number(a === PREFERRED) || a.localeCompare(b));
}

export type Prompt = {
  instructions: string;
  data: string;
  /** Tokens de contexto y de respuesta. */
  limits: { context: number; output: number };
};

type ChatPart = {
  message?: { content?: unknown };
  done?: unknown;
  done_reason?: unknown;
  error?: unknown;
};

function chatPayload(model: string, { instructions, data, limits }: Prompt) {
  return {
    model,
    messages: [
      { role: "system", content: instructions },
      { role: "user", content: data },
    ],
    think: false,
    keep_alive: KEEP_ALIVE,
    options: { temperature: 0.2, num_ctx: limits.context, num_predict: limits.output },
  };
}

/** Escribe la respuesta según llega: en un portátil tarda y se puede ir leyendo. */
export async function streamText(
  model: string,
  prompt: Prompt,
  onText: (text: string) => void,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const response = await requestOllama(
    "/api/chat",
    { ...chatPayload(model, prompt), stream: true },
    signal,
    fetcher,
  );
  if (!response.body) throw new OllamaError("invalid-output");

  const decoder = new TextDecoder();
  const reader = response.body.getReader();
  let pending = "";
  let text = "";
  const read = (line: string) => {
    if (!line.trim()) return;
    const part = JSON.parse(line) as ChatPart;
    if (part.error) throw new OllamaError("ollama-http-error");
    if (typeof part.message?.content !== "string") return;
    text += part.message.content;
    onText(text);
  };

  for (;;) {
    const { done, value } = await reader.read();
    pending += decoder.decode(value, { stream: !done });
    const lines = pending.split("\n");
    pending = lines.pop() ?? "";
    lines.forEach(read);
    if (done) break;
  }
  read(pending);
  return text.trim();
}

export async function completeJson(
  model: string,
  prompt: Prompt,
  format: object,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  const response = await requestOllama(
    "/api/chat",
    { ...chatPayload(model, prompt), format, stream: false },
    signal,
    fetcher,
  );
  const { message, done_reason } = (await response.json()) as ChatPart;
  // Cortada por longitud, la lista llega a medias y no es JSON válido.
  if (done_reason === "length" || typeof message?.content !== "string") {
    throw new OllamaError("invalid-output");
  }
  try {
    return JSON.parse(message.content);
  } catch {
    throw new OllamaError("invalid-output");
  }
}
