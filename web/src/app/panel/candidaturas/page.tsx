import { ApplicationBoard } from "@/features/panel/applications/application-board";
import { getApplications } from "@/features/panel/applications/repository";
import { PendingMail } from "@/features/panel/mail/pending-mail";
import { getPendingMail } from "@/features/panel/mail/repository";
import { requireUser } from "@/features/panel/auth/session";

export default async function ApplicationsPage() {
  const user = await requireUser();

  const [applications, mail] = await Promise.all([
    getApplications(user.id),
    getPendingMail(user.id),
  ]);

  return (
    <main className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <PendingMail mail={mail} applications={applications} />
      <ApplicationBoard applications={applications} />
    </main>
  );
}
