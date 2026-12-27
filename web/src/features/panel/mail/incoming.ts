import type { IncomingMail } from "./repository";

export const MAX_MESSAGES = 40;
const MAX_BODY = 3_000;
const MAX_SUBJECT = 200;

/** Valida el envío de Apps Script. Null si no tiene la forma esperada. */
export function parseIncoming(payload: unknown): IncomingMail[] | null {
  const messages = (payload as { messages?: unknown } | null)?.messages;
  if (!Array.isArray(messages) || messages.length > MAX_MESSAGES) return null;

  const result: IncomingMail[] = [];
  for (const message of messages) {
    if (typeof message !== "object" || message === null) return null;
    const { id, date, fromName, subject, body } = message as Record<string, unknown>;
    if (
      typeof id !== "string" || !/^[\w-]{1,64}$/.test(id) ||
      typeof date !== "string" || Number.isNaN(Date.parse(date)) ||
      typeof fromName !== "string" ||
      typeof subject !== "string" ||
      typeof body !== "string"
    ) return null;
    result.push({
      id,
      date: new Date(date).toISOString(),
      fromName: fromName.slice(0, MAX_SUBJECT),
      // PostgreSQL no admite el carácter nulo en un texto.
      subject: subject.replaceAll("\0", "").slice(0, MAX_SUBJECT),
      body: body.slice(0, MAX_BODY),
    });
  }
  return result.sort((a, b) => a.date.localeCompare(b.date));
}
