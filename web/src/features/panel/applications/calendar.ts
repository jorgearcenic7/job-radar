import { addDays } from "./agenda.ts";
import type { Application } from "./application.ts";

const LINE_BYTES = 74;
const encoder = new TextEncoder();

const escapeText = (text: string) =>
  text.replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");

/** El formato limita cada línea a 75 bytes; la continuación empieza con espacio. */
function fold(line: string): string {
  const lines: string[] = [];
  let current = "";
  for (const character of line) {
    if (encoder.encode(current + character).length > LINE_BYTES) {
      lines.push(current);
      current = " ";
    }
    current += character;
  }
  return [...lines, current].join("\r\n");
}

/** Evento de día completo: el panel guarda el día, no la hora. */
export function calendarEvent(
  { id, company, title, nextStep }: Pick<Application, "id" | "company" | "title" | "nextStep">,
  day: string,
  now: Date,
): string {
  const compact = (value: string) => value.replaceAll("-", "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Job Radar//Panel//ES",
    "BEGIN:VEVENT",
    `UID:${id}@job-radar`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART;VALUE=DATE:${compact(day)}`,
    `DTEND;VALUE=DATE:${compact(addDays(day, 1))}`,
    `SUMMARY:${escapeText(`${nextStep || "Revisar candidatura"} · ${company}`)}`,
    `DESCRIPTION:${escapeText(title)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
