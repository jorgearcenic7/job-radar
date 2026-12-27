/** Puerto de inferencia estructurada para la revisión generativa local. */
export type LocalChatModel = {
  readonly id: string;
  complete(input: {
    instructions: string;
    data: string;
    format: Record<string, unknown>;
    signal: AbortSignal;
    /** Tokens de contexto y de respuesta. Por defecto, los de la revisión ATS. */
    limits?: { context: number; output: number };
  }): Promise<unknown>;
};
