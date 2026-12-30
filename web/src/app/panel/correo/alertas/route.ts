import { parseAlerts } from "@/features/panel/alerts/alert-offer";
import { saveAlerts } from "@/features/panel/alerts/repository";
import { readScriptRequest } from "@/features/panel/mail/request";

/** Ofertas de las alertas de LinkedIn que envía el script de Gmail (ADR 0010). */
export async function POST(request: Request): Promise<Response> {
  const read = await readScriptRequest(request, parseAlerts);
  return read instanceof Response ? read : Response.json(await saveAlerts(read.userId, read.data));
}
