/** Puerto de inferencia estructurada para la revisión generativa local. */
export type LocalChatModel = {
  readonly id: string;
  complete(input: {
    instructions: string;
    data: string;
    format: Record<string, unknown>;
    signal: AbortSignal;
  }): Promise<unknown>;
};
