/*
Qué toca hacer con las candidaturas vivas. Es puro: recibe el día de hoy y no
lee la hora, así el servidor y las pruebas deciden lo mismo.
*/
import { isActive, type Application } from "./application.ts";

export type Reminder = {
  id: string;
  company: string;
  title: string;
  text: string;
  /** La persona le puso fecha; si no, el aviso sale del tiempo que lleva parada. */
  planned: boolean;
};

const DAY = 24 * 60 * 60 * 1000;
const SOON_DAYS = 2;
const SAVED_DAYS = 7;
const INTERVIEW_DAYS = 3;
const SILENCE_DAYS = 14;
/** Desde aquí ya no se insiste una a una: se ofrece darlas por no respondidas. */
export const FORGOTTEN_DAYS = 45;

const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" });
const shortDate = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", timeZone: "UTC" });

/** Día en España con la forma AAAA-MM-DD. */
export const localDay = (date: Date): string => dayFormat.format(date);

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);
}

export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  // Descarta fechas como el 31 de febrero, que algunos motores desplazan.
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY);

function dated({ nextStep, nextStepOn }: Application, today: string): string | null {
  const days = daysBetween(today, nextStepOn!);
  if (days > SOON_DAYS) return null;
  const when =
    days === 0 ? "Hoy" : days === 1 ? "Mañana" : days > 1 ? "Pasado mañana" : `Desde el ${shortDate.format(new Date(nextStepOn!))}`;
  return `${when}: ${nextStep || "revisar esta candidatura"}`;
}

function daysWaiting({ events, updatedAt }: Application, today: string): number {
  return daysBetween(localDay(new Date(events[0]?.occurredAt ?? updatedAt)), today);
}

const isForgotten = (application: Application, today: string) =>
  application.status === "applied" &&
  !application.nextStepOn &&
  daysWaiting(application, today) >= FORGOTTEN_DAYS;

export function forgotten(applications: Application[], today: string): Application[] {
  return applications.filter((application) => isForgotten(application, today));
}

function undated(
  application: Application,
  today: string,
  closed: ReadonlySet<string>,
): { text: string; waiting: number } | null {
  const { id, status, nextStep } = application;
  const waiting = daysWaiting(application, today);
  if (status === "saved" && closed.has(id)) {
    return { text: "La oferta ya no está publicada", waiting };
  }
  if (status === "saved" && waiting >= SAVED_DAYS) {
    return { text: `Guardada hace ${waiting} días y sin presentar`, waiting };
  }
  if (status === "interview" && !nextStep && waiting >= INTERVIEW_DAYS) {
    return { text: "En entrevistas y sin siguiente paso anotado", waiting };
  }
  if (status === "applied" && waiting >= SILENCE_DAYS && !isForgotten(application, today)) {
    return { text: `Sin noticias desde hace ${waiting} días`, waiting };
  }
  return null;
}

/** Primero lo que tiene fecha, de antes a después; luego lo que más espera. */
export function agenda(
  applications: Application[],
  today: string,
  closed: ReadonlySet<string> = new Set(),
): Reminder[] {
  const withDate: (Reminder & { on: string })[] = [];
  const waiting: (Reminder & { days: number })[] = [];

  for (const application of applications) {
    if (!isActive(application.status)) continue;
    const { id, company, title, nextStepOn } = application;
    if (nextStepOn) {
      // Con fecha futura no se insiste: la persona ya decidió cuándo mirarla.
      const text = dated(application, today);
      if (text) withDate.push({ id, company, title, text, planned: true, on: nextStepOn });
      continue;
    }
    const pending = undated(application, today, closed);
    if (pending) waiting.push({ id, company, title, text: pending.text, planned: false, days: pending.waiting });
  }

  withDate.sort((a, b) => a.on.localeCompare(b.on));
  waiting.sort((a, b) => b.days - a.days);
  return [...withDate, ...waiting].map(({ id, company, title, text, planned }) => ({ id, company, title, text, planned }));
}
