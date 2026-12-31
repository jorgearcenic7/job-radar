import { requireUser } from "@/features/panel/auth/session";
import { getMailConnection } from "@/features/panel/mail/repository";
import { ProfileSettings } from "@/features/panel/profile/profile-settings";
import { getAnswers, getProfile } from "@/features/panel/profile/repository";

/** La pone Vercel. Cada despliegue tiene además su propia dirección, que no sirve para el correo. */
const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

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
      <ProfileSettings
        user={{ id: user.id, username: user.username }}
        profile={profile}
        answers={answers}
        connection={connection}
        siteUrl={productionHost && `https://${productionHost}`}
      />
    </main>
  );
}
