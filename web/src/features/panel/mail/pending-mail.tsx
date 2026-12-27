"use client";

import { STATUSES, type Application, type Status } from "../applications/application";
import { decideMail } from "./actions";
import type { MailStatus } from "./classify";
import { NEW_APPLICATION } from "./link";
import type { PendingMail as Mail } from "./repository";

const dateFormat = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", timeZone: "Europe/Madrid" });
const SUGGESTED: Record<MailStatus, Status> = {
  applied: "applied",
  interview: "interview",
  rejected: "rejected",
  unclear: "applied",
};

export function PendingMail({ mail, applications }: { mail: Mail[]; applications: Application[] }) {
  if (mail.length === 0) return null;

  return (
    <section className="panel-card" aria-labelledby="pending-mail">
      <h2 id="pending-mail" className="panel-heading">Correos por revisar</h2>
      <p className="panel-note mt-1">
        Hablan de una candidatura, pero no está claro de cuál o qué dicen. Decide tú.
      </p>
      <ul className="mt-3 divide-y divide-slate-200">
        {mail.map(({ id, receivedAt, subject, company, title, status }) => (
          <li key={id} className="grid grid-cols-[minmax(0,1fr)] gap-3 py-4 last:pb-0">
            <p className="text-sm">
              <strong className="break-words">{subject}</strong>
              <span className="text-slate-500">
                {" "}· {dateFormat.format(new Date(receivedAt))}
                {company && ` · ${company}`}
                {title && ` · ${title}`}
              </span>
            </p>
            <form action={decideMail} className="flex flex-wrap gap-2">
              <input type="hidden" name="messageId" value={id} />
              <select name="applicationId" required className="company-select w-full min-w-0 sm:w-auto sm:flex-1" aria-label="Candidatura" defaultValue="">
                <option value="" disabled>Elige la candidatura</option>
                {company && <option value={NEW_APPLICATION}>Añadirla: no está en el panel</option>}
                {applications.map((application) => (
                  <option key={application.id} value={application.id}>{application.company} · {application.title}</option>
                ))}
              </select>
              <select name="status" className="company-select" aria-label="Nuevo estado" defaultValue={SUGGESTED[status]}>
                {Object.entries(STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <button className="ats-quiet-button">Aplicar</button>
              <button className="panel-quiet px-2" name="decision" value="ignore" formNoValidate>Ignorar</button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
