import { parseIncoming } from "@/features/panel/mail/incoming";
import { processMail } from "@/features/panel/mail/repository";
import { readScriptRequest } from "@/features/panel/mail/request";

/**
 * Recibe los correos que envía el script de Gmail de cada persona. Se autentica
 * con su propio token, no con la sesión: un token solo permite añadir avisos
 * y alertas, y consultar las ofertas nuevas de su perfil.
 */
export async function POST(request: Request): Promise<Response> {
  const read = await readScriptRequest(request, parseIncoming);
  return read instanceof Response ? read : Response.json(await processMail(read.userId, read.data));
}
