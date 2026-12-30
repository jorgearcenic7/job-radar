/**
 * Bolsas de las que llegan ofertas. Sus condiciones piden citarlas con un
 * enlace visible. Las claves son los `source` de job_radar/connectors/boards.py.
 */
const JOB_BOARDS = {
  himalayas: { name: "Himalayas", url: "https://himalayas.app" },
  jobicy: { name: "Jobicy", url: "https://jobicy.com" },
} as const;

export type BoardCredit = { name: string; url: string };

export function jobBoardOf(source: string): BoardCredit | null {
  return Object.hasOwn(JOB_BOARDS, source)
    ? JOB_BOARDS[source as keyof typeof JOB_BOARDS]
    : null;
}
