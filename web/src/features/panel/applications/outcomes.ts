import type { Application, Status } from "./application.ts";
import { daysBetween, localDay } from "./agenda.ts";

const MIN_APPLIED = 3;
const APPLIED: Status[] = ["applied", "interview", "offer", "accepted", "rejected", "silent"];
const INTERVIEWED: Status[] = ["interview", "offer", "accepted"];

export type Outcomes = {
  applied: number;
  answered: number;
  interviewed: number;
  /** Mediana de días hasta la primera respuesta; null sin datos. */
  days: number | null;
};

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

/**
 * Resultado de las solicitudes presentadas, según su historial. Null si hay tan
 * pocas que un resumen no diría nada.
 */
export function outcomes(applications: Application[]): Outcomes | null {
  const waits: number[] = [];
  let applied = 0;
  let answered = 0;
  let interviewed = 0;

  for (const { status, events } of applications) {
    const reached = (wanted: Status[]) =>
      wanted.includes(status) || events.some((event) => wanted.includes(event.status));
    if (!reached(APPLIED)) continue;
    applied += 1;
    if (reached(INTERVIEWED)) interviewed += 1;
    if (!reached([...INTERVIEWED, "rejected"])) continue;
    answered += 1;

    // El historial llega del más reciente al más antiguo.
    const oldestFirst = [...events].reverse();
    const sent = oldestFirst.find((event) => event.status === "applied");
    const answer = oldestFirst.find(
      (event) => event.status === "rejected" || INTERVIEWED.includes(event.status),
    );
    if (!sent || !answer) continue;
    const days = daysBetween(localDay(new Date(sent.occurredAt)), localDay(new Date(answer.occurredAt)));
    if (days >= 0) waits.push(days);
  }

  return applied < MIN_APPLIED ? null : { applied, answered, interviewed, days: median(waits) };
}

export function describeOutcomes({ applied, answered, interviewed, days }: Outcomes): string {
  if (answered === 0) return `Has presentado ${applied} y todavía no te han respondido.`;
  const wait =
    days === null ? "" : days === 0 ? ", normalmente el mismo día" : `, normalmente en ${days} ${days === 1 ? "día" : "días"}`;
  const interviews =
    interviewed === 0
      ? "Ninguna ha llegado a entrevista."
      : `${interviewed} ${interviewed === 1 ? "ha" : "han"} llegado a entrevista.`;
  return `Has presentado ${applied} y te han respondido a ${answered}${wait}. ${interviews}`;
}
