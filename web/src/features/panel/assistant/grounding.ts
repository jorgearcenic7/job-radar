import { analyzeMatch } from "../../ats/cv-match/domain/analyze-match.ts";

/*
Comprobación sin IA de lo que escribe la IA. Un modelo pequeño inventa cifras y
tecnologías con naturalidad; estas dos cosas se pueden contrastar con el CV.
*/
export type Ungrounded = { numbers: string[]; skills: string[] };

const NUMBER = /\d+(?:[.,]\d+)*/g;
const digits = (text: string) => new Set((text.match(NUMBER) ?? []).map((n) => n.replace(/[.,]/g, "")));

/** Cifras que no salen en ninguna fuente y conocimientos que el CV no respalda. */
export function findUngrounded(text: string, cvText: string, otherSources = ""): Ungrounded {
  const known = digits(`${cvText}\n${otherSources}`);
  const numbers = (text.match(NUMBER) ?? []).filter((n) => !known.has(n.replace(/[.,]/g, "")));
  const skills = analyzeMatch(cvText, text)
    .requirements.filter(
      ({ requirement, status }) => requirement.kind === "concept" && status === "missing",
    )
    .map(({ requirement }) => requirement.label);
  return { numbers: [...new Set(numbers)], skills: [...new Set(skills)] };
}

const plain = (text: string) => text.toLowerCase().replace(/^[\s•*·–-]+/, "").replace(/\s+/g, " ").trim();

/** La cita está en el CV palabra por palabra, salvo espacios y viñeta. */
export function isQuoted(quote: string, cvText: string): boolean {
  const wanted = plain(quote);
  return wanted.length >= 8 && plain(cvText.replace(/\n\s*[•*·–-]\s*/g, "\n")).includes(wanted);
}
