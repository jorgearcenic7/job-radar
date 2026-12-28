import { cosine } from "../../ats/cv-match/domain/semantic-candidates.ts";
import type { EmbeddingModel } from "../../ats/review/semantic/embedding-model.ts";

const BATCH = 16;

// Un título no cambia de significado: solo se calcula una vez por visita.
let known: { targets: string; values: Map<string, number> } | undefined;

/** Similitud de cada título con el puesto buscado más parecido. */
export async function titleSimilarity(
  model: EmbeddingModel,
  titles: string[],
  targets: string[],
  signal: AbortSignal,
): Promise<ReadonlyMap<string, number>> {
  const key = JSON.stringify(targets);
  if (known?.targets !== key) known = { targets: key, values: new Map() };
  const { values } = known;

  const missing = [...new Set(titles)].filter((title) => !values.has(title));
  if (missing.length > 0) {
    const wanted = await model.embedQueries(targets);
    for (let start = 0; start < missing.length; start += BATCH) {
      signal.throwIfAborted();
      const batch = missing.slice(start, start + BATCH);
      const { vectors, dimensions } = await model.embedPassages(batch);
      batch.forEach((title, index) => {
        const similarities = targets.map((_, target) =>
          cosine(vectors, index, wanted.vectors, target, dimensions),
        );
        values.set(title, Math.max(...similarities));
      });
    }
  }
  return new Map(values);
}
