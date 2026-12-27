import { isPanelConfigured } from "@/features/panel/db";
import { parseIncoming } from "@/features/panel/mail/incoming";
import { processMail, userOfToken } from "@/features/panel/mail/repository";

const MAX_BYTES = 512 * 1024;
const BEARER = /^Bearer ([\w-]{43})$/;

/**
 * Recibe los correos que envía el script de Gmail de cada persona. Se autentica
 * con su propio token, no con la sesión: un token solo permite añadir avisos.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isPanelConfigured) return new Response(null, { status: 404 });

  const token = BEARER.exec(request.headers.get("authorization") ?? "")?.[1];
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
  const messages = parseIncoming(payload);
  if (!messages) return new Response(null, { status: 400 });

  return Response.json(await processMail(userId, messages));
}
