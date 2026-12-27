import Link from "next/link";

import { requireUser } from "@/features/panel/auth/session";
import { ForYou } from "@/features/panel/for-you/for-you";
import { getCandidates } from "@/features/panel/for-you/repository";
import { canSearch } from "@/features/panel/profile/profile";
import { getProfile } from "@/features/panel/profile/repository";

export default async function PanelPage() {
  const user = await requireUser();
  const profile = await getProfile(user.id);

  if (!canSearch(profile)) {
    return (
      <main className="panel-card">
        <h1 className="panel-heading">Empieza por tu perfil</h1>
        <p className="panel-note mt-2">
          Indica qué puestos buscas y desde dónde quieres trabajar. Con eso ya se eligen tus ofertas.
        </p>
        <Link href="/panel/perfil" className="primary-button mt-5 inline-flex">Completar mi perfil</Link>
      </main>
    );
  }

  return (
    <main>
      <ForYou
        userId={user.id}
        candidates={await getCandidates(profile)}
        targets={{ titles: profile.targetTitles, families: profile.targetFamilies }}
      />
    </main>
  );
}
