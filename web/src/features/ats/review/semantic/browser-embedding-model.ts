import { semanticEngine } from "../../cv-match/infrastructure/semantic-engine.ts";
import {
  SemanticEngineError,
  type SemanticEngine,
} from "../../cv-match/infrastructure/semantic-engine-types.ts";
import { e5EmbeddingModel } from "./embedding-model.ts";

/** Comparte la carga inicial entre revisiones de la misma página. */
export function createBrowserEmbeddingModel(engine: SemanticEngine) {
  let loading: Promise<void> | undefined;

  async function load() {
    const manifest = await engine.manifest();
    if (!manifest) {
      throw Object.assign(new Error("semantic-model-unavailable"), {
        code: "semantic-model-unavailable",
      });
    }
    await engine.load(manifest, () => undefined);
  }

  return e5EmbeddingModel({
    async embed(texts) {
      const current = loading ??= load().catch((error: unknown) => {
        loading = undefined;
        throw error;
      });
      await current;
      try {
        return await engine.embed(texts);
      } catch (error) {
        if (
          loading === current &&
          error instanceof SemanticEngineError &&
          (error.code === "not-loaded" || error.code === "crashed")
        ) {
          loading = undefined;
        }
        throw error;
      }
    },
  });
}

const browserEmbeddings = createBrowserEmbeddingModel(semanticEngine);

export function defaultBrowserEmbeddings() {
  if (typeof window !== "undefined" && semanticEngine.supported) {
    return browserEmbeddings;
  }
}
