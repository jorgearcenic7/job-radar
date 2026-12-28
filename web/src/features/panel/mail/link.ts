import { canAdvance, type Status } from "../applications/application.ts";
import type { Mail, MailReading } from "./classify.ts";

/** Opción de la persona cuando la candidatura no está en el panel. */
export const NEW_APPLICATION = "new";

export type Tracked = { id: string; company: string; title: string; status: Status };

export type Link =
  /** Se sabe a qué candidatura corresponde. `status` null si no la cambia. */
  | { kind: "matched"; id: string; status: Status | null }
  /** Primer aviso de una candidatura que no estaba en el panel. */
  | { kind: "new" }
  /** Hay dudas: decide la persona. */
  | { kind: "review" };

const words = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter(Boolean);

function mentions(text: string[], phrase: string): boolean {
  const target = words(phrase);
  return (
    target.length > 0 &&
    text.some((_, start) => target.every((word, i) => text[start + i] === word))
  );
}

/** Los dos títulos comparten la mayoría de sus palabras. */
function sameTitle(a: string, b: string): boolean {
  const left = new Set(words(a));
  const right = new Set(words(b));
  if (left.size === 0 || right.size === 0) return false;
  const shared = [...left].filter((word) => right.has(word)).length;
  return shared / Math.max(left.size, right.size) >= 0.6;
}

const STAGES: Status[] = ["saved", "applied", "interview", "offer"];

/**
 * Un correo solo hace avanzar un proceso vivo o sin respuesta. No reabre uno terminado ni lo
 * devuelve a una fase anterior: los correos pueden llegar desordenados.
 */
function nextStatus(current: Status, incoming: "applied" | "interview" | "rejected"): Status | null {
  if (!canAdvance(current)) return null;
  if (incoming === "rejected") return "rejected";
  const stage = STAGES.indexOf(current === "silent" ? "applied" : current);
  return STAGES.indexOf(incoming) > stage ? incoming : null;
}

export function linkMail(mail: Mail, reading: MailReading, tracked: Tracked[]): Link {
  const text = words(`${mail.fromName} . ${mail.subject} . ${reading.company} . ${mail.body.slice(0, 600)}`);
  const sameCompany = tracked.filter(({ company }) => mentions(text, company));

  let candidates = sameCompany;
  if (reading.title) {
    const matching = sameCompany.filter(({ title }) => sameTitle(title, reading.title));
    // Un acuse de otro puesto de la misma empresa es otra candidatura.
    if (matching.length === 0 && reading.status === "applied" && reading.company) return { kind: "new" };
    if (matching.length > 0) candidates = matching;
    else return { kind: "review" };
  }
  if (candidates.length > 1) {
    const alive = candidates.filter(({ status }) => canAdvance(status));
    if (alive.length > 0) candidates = alive;
  }

  if (reading.status === "unclear") return { kind: "review" };
  if (candidates.length === 1) {
    const [{ id, status }] = candidates;
    return { kind: "matched", id, status: nextStatus(status, reading.status) };
  }
  if (candidates.length === 0 && reading.status === "applied" && reading.company) {
    return { kind: "new" };
  }
  return { kind: "review" };
}
