import { semanticEngine } from "../../cv-match/infrastructure/semantic-engine.ts";
import {
  SemanticEngineError,
  type SemanticEngine,
} from "../../cv-match/infrastructure/semantic-engine-types.ts";
import { e5EmbeddingModel } from "./embedding-model.ts";

/** Comparte la carga inicial entre revisiones de la misma página. */
type DownloadListener = (loaded: number, total: number) => void;

export function createBrowserEmbeddingModel(
  engine: SemanticEngine,
  onProgress: DownloadListener = () => undefined,
) {
  let loading: Promise<void> | undefined;

  async function load() {
    const manifest = await engine.manifest();
    if (!manifest) {
      throw Object.assign(new Error("semantic-model-unavailable"), {
        code: "semantic-model-unavailable",
      });
    }
    await engine.load(manifest, onProgress);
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

const downloadListeners = new Set<DownloadListener>();
const browserEmbeddings = createBrowserEmbeddingModel(semanticEngine, (loaded, total) => {
  downloadListeners.forEach((listen) => listen(loaded, total));
});

export function subscribeEmbeddingDownload(listener: DownloadListener) {
  downloadListeners.add(listener);
  return () => { downloadListeners.delete(listener); };
}

/** Si el modelo ya está en el dispositivo, usarlo no descarga nada. */
export async function isEmbeddingModelReady(): Promise<boolean> {
  if (!semanticEngine.supported) return false;
  const manifest = await semanticEngine.manifest();
  return manifest !== null && semanticEngine.isDownloaded(manifest);
}

export function defaultBrowserEmbeddings() {
  if (typeof window !== "undefined" && semanticEngine.supported) {
    return browserEmbeddings;
  }
}
