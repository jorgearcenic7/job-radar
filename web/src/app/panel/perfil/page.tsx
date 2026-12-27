import { requireUser } from "@/features/panel/auth/session";
import { CvSection } from "@/features/panel/cv/cv-section";
import { AnswersSection } from "@/features/panel/profile/answers-section";
import { ProfileForm } from "@/features/panel/profile/profile-form";
import { getAnswers, getProfile } from "@/features/panel/profile/repository";

export default async function ProfilePage() {
  const user = await requireUser();
  const [profile, answers] = await Promise.all([
    getProfile(user.id),
    getAnswers(user.id),
  ]);

  return (
    <main className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Tu perfil</h1>
      <ProfileForm profile={profile} />
      <CvSection userId={user.id} />
      <AnswersSection answers={answers} />
    </main>
  );
}
