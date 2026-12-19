/*
Puerto de los modelos de embeddings que usa el revisor semántico, y su adaptador para
multilingual-e5-small en el navegador.

Cada modelo decide cómo prepara los textos: e5 espera los prefijos `query: ` y `passage: `, otros
modelos no. Por eso el revisor pide por separado los vectores de las consultas (requisitos) y de
los pasajes (frases del CV), y el modelo devuelve vectores normalizados, de modo que el producto
escalar es la similitud coseno.
*/
import {
  e5Passage,
  e5Query,
} from "../../cv-match/domain/semantic-candidates.ts";

export type Embeddings = { vectors: Float32Array; dimensions: number };

export type EmbeddingModel = {
  /** Identificador estable del modelo, por ejemplo `multilingual-e5-small`. */
  readonly id: string;
  embedQueries(texts: string[]): Promise<Embeddings>;
  embedPassages(texts: string[]): Promise<Embeddings>;
};

/** Lo único que el adaptador necesita del motor semántico del navegador. */
export type TextEmbedder = {
  embed(texts: string[]): Promise<Embeddings>;
};

/** multilingual-e5-small sobre el motor del navegador (Web Worker con ONNX Runtime). */
export function e5EmbeddingModel(engine: TextEmbedder): EmbeddingModel {
  return {
    id: "multilingual-e5-small",
    embedQueries: (texts) => engine.embed(texts.map(e5Query)),
    embedPassages: (texts) => engine.embed(texts.map(e5Passage)),
  };
}
