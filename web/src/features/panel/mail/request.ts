import "server-only";

import { isPanelConfigured } from "../db";
import { bearerToken, userOfToken } from "./repository";

const MAX_BYTES = 512 * 1024;

/** Envío del script de Gmail: comprueba su token y lee el JSON, o devuelve el error. */
export async function readScriptRequest<T>(
  request: Request,
  parse: (payload: unknown) => T | null,
): Promise<{ userId: string; data: T } | Response> {
  if (!isPanelConfigured) return new Response(null, { status: 404 });

  const token = bearerToken(request);
  const userId = token && (await userOfToken(token));
  if (!userId) return new Response(null, { status: 401 });

  const text = await request.text();
  if (text.length > MAX_BYTES) return new Response(null, { status: 413 });

  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const data = parse(payload);
  return data === null ? new Response(null, { status: 400 }) : { userId, data };
}
