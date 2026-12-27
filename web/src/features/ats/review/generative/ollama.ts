import type { LocalChatModel } from "./chat-model.ts";

export const ollamaOrigin = "http://127.0.0.1:11434";
export const ollamaModelName = "qwen3:4b-instruct";

const reviewLimits = { context: 3072, output: 192 };

class OllamaReviewError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

type LoopbackRequest = RequestInit & { targetAddressSpace: "loopback" };

async function postOllama(
  route: "/api/chat" | "/api/show",
  payload: object,
  signal: AbortSignal,
  fetcher: typeof fetch,
): Promise<unknown> {
  const options: LoopbackRequest = {
    method: "POST",
    mode: "cors",
    targetAddressSpace: "loopback",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  };
  let response: Response;
  try {
    response = await fetcher(ollamaOrigin + route, options);
  } catch {
    signal.throwIfAborted();
    throw new OllamaReviewError("ollama-unreachable");
  }
  if (!response.ok) {
    throw new OllamaReviewError(
      response.status === 404 ? "ollama-model-missing" : "ollama-http-error",
    );
  }
  try {
    return await response.json();
  } catch {
    signal.throwIfAborted();
    throw new OllamaReviewError("invalid-output");
  }
}

function assertBrowserContext() {
  if (typeof window === "undefined" || !window.isSecureContext) {
    throw new OllamaReviewError("ollama-insecure-context");
  }
}

/** Comprobación explícita desde el navegador. No carga el modelo ni envía el CV. */
export async function checkBrowserOllama(signal?: AbortSignal): Promise<void> {
  assertBrowserContext();
  const timeout = AbortSignal.timeout(10_000);
  await checkModel(signal ? AbortSignal.any([signal, timeout]) : timeout, fetch);
}

async function checkModel(signal: AbortSignal, fetcher: typeof fetch) {
  const response = await postOllama(
    "/api/show",
    { model: ollamaModelName },
    signal,
    fetcher,
  );
  const details = (
    response as { details?: { quantization_level?: unknown } } | null
  )?.details;
  if (details?.quantization_level !== "Q4_K_M") {
    throw new OllamaReviewError("ollama-model-mismatch");
  }
}

/** También se utiliza en el benchmark local. La dirección y el modelo son fijos. */
export function createOllamaModel(fetcher: typeof fetch = fetch): LocalChatModel {
  let verified = false;
  return {
    id: `ollama:${ollamaModelName}`,
    async complete({ instructions, data, format, signal, limits = reviewLimits }) {
      if (!verified) {
        await checkModel(AbortSignal.any([signal, AbortSignal.timeout(10_000)]), fetcher);
        verified = true;
      }
      const response = await postOllama(
        "/api/chat",
        {
          model: ollamaModelName,
          messages: [
            { role: "system", content: instructions },
            { role: "user", content: data },
          ],
          stream: false,
          think: false,
          format,
          keep_alive: "1m",
          options: { temperature: 0, num_ctx: limits.context, num_batch: 128, num_predict: limits.output },
        },
        signal,
        fetcher,
      );
      const result = response as {
        done?: unknown;
        done_reason?: unknown;
        message?: { content?: unknown };
      } | null;
      const content = result?.message?.content;
      if (
        result?.done !== true ||
        result.done_reason === "length" ||
        typeof content !== "string" ||
        content.length > 4096
      ) {
        throw new OllamaReviewError("invalid-output");
      }
      try {
        return JSON.parse(content) as unknown;
      } catch {
        throw new OllamaReviewError("invalid-output");
      }
    },
  };
}

/** La aplicación lo crea solo al habilitar la revisión local. */
export function createBrowserOllamaModel(): LocalChatModel {
  assertBrowserContext();
  return createOllamaModel();
}
