export const STATUSES = {
  saved: "Guardada",
  applied: "Presentada",
  interview: "Entrevista",
  offer: "Oferta recibida",
  accepted: "Aceptada",
  rejected: "Rechazada",
  silent: "Sin respuesta",
  discarded: "Descartada",
  closed: "Vacante cerrada",
} as const;

export type Status = keyof typeof STATUSES;

/** Procesos vivos, en el orden en que avanzan. */
export const ACTIVE_STATUSES = ["saved", "applied", "interview", "offer"] as const satisfies readonly Status[];

export type ApplicationEvent = {
  status: Status;
  origin: "manual" | "email";
  evidence: string;
  occurredAt: string;
};

export type Application = {
  id: string;
  company: string;
  title: string;
  /** Oferta del radar; null si se añadió a mano o llegó por correo. */
  offer: { source: string; job: string } | null;
  location: string;
  url: string;
  status: Status;
  nextStep: string;
  /** Día en que toca, AAAA-MM-DD. */
  nextStepOn: string | null;
  notes: string;
  updatedAt: string;
  events: ApplicationEvent[];
};

export function isStatus(value: unknown): value is Status {
  return typeof value === "string" && Object.hasOwn(STATUSES, value);
}

export function isActive(status: Status): boolean {
  return (ACTIVE_STATUSES as readonly Status[]).includes(status);
}

/** Puede recibir novedades: una empresa que calló a veces contesta meses después. */
export function canAdvance(status: Status): boolean {
  return isActive(status) || status === "silent";
}

const searchable = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/** Empresa, puesto o notas contienen todas las palabras. */
export function matchesSearch(
  { company, title, notes }: Pick<Application, "company" | "title" | "notes">,
  query: string,
): boolean {
  const text = searchable(`${company} ${title} ${notes}`);
  return searchable(query).split(/\s+/).every((word) => text.includes(word));
}

export type NewApplication = { company: string; title: string; url: string };

/** Candidatura añadida a mano, de una web que el radar no sigue. */
export function parseNewApplication(
  form: FormData,
  safeUrl: (value: string) => string | null,
): NewApplication | { error: string } {
  const text = (name: string, limit: number) => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim().slice(0, limit) : "";
  };
  const company = text("company", 120);
  const title = text("title", 200);
  if (!company || !title) return { error: "Indica la empresa y el puesto." };

  const rawUrl = text("url", 2_000);
  const url = rawUrl ? safeUrl(rawUrl) : "";
  if (url === null) return { error: "El enlace debe empezar por https://." };
  return { company, title, url };
}
