import { agenda, localDay } from "@/features/panel/applications/agenda";
import { AgendaList } from "@/features/panel/applications/agenda-list";
import { ApplicationBoard } from "@/features/panel/applications/application-board";
import { findClosedOffers, getApplications } from "@/features/panel/applications/repository";
import { PendingMail } from "@/features/panel/mail/pending-mail";
import { getPendingMail } from "@/features/panel/mail/repository";
import { requireUser } from "@/features/panel/auth/session";

export default async function ApplicationsPage() {
  const user = await requireUser();

  const [applications, mail, closed] = await Promise.all([
    getApplications(user.id),
    getPendingMail(user.id),
    findClosedOffers(user.id),
  ]);

  return (
    <main className="page grid grid-cols-[minmax(0,1fr)] gap-8">
      <AgendaList reminders={agenda(applications, localDay(new Date()), closed)} />
      <PendingMail mail={mail} applications={applications} />
      <ApplicationBoard applications={applications} />
    </main>
  );
}
