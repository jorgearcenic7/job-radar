import { ApplicationBoard } from "@/features/panel/applications/application-board";
import { getApplications } from "@/features/panel/applications/repository";
import { requireUser } from "@/features/panel/auth/session";

export default async function ApplicationsPage() {
  const user = await requireUser();

  return (
    <main>
      <ApplicationBoard applications={await getApplications(user.id)} />
    </main>
  );
}
