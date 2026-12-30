import { AccountSection } from "@/features/panel/account/account-section";
import { requireUser } from "@/features/panel/auth/session";
import { CvSection } from "@/features/panel/cv/cv-section";
import { MailSection } from "@/features/panel/mail/mail-section";
import { getMailConnection } from "@/features/panel/mail/repository";
import { AnswersSection } from "@/features/panel/profile/answers-section";
import { ProfileForm } from "@/features/panel/profile/profile-form";
import { getAnswers, getProfile } from "@/features/panel/profile/repository";

export default async function ProfilePage() {
  const user = await requireUser();
  const [profile, answers, connection] = await Promise.all([
    getProfile(user.id),
    getAnswers(user.id),
    getMailConnection(user.id),
  ]);

  return (
    <main className="page grid grid-cols-[minmax(0,1fr)] gap-6">
      <h1 className="page-title">Tu perfil</h1>
      <ProfileForm profile={profile} />
      <CvSection userId={user.id} />
      <AnswersSection answers={answers} />
      <MailSection connection={connection} />
      <AccountSection userId={user.id} username={user.username} />
    </main>
  );
}
