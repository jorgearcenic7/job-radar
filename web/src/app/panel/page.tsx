import Link from "next/link";

import { requireUser } from "@/features/panel/auth/session";
import { ForYou } from "@/features/panel/for-you/for-you";
import { showHiddenOffers } from "@/features/panel/for-you/actions";
import { countHidden, withoutSeen } from "@/features/panel/for-you/hidden-offers";
import { getCandidates } from "@/features/panel/for-you/repository";
import { canSearch } from "@/features/panel/profile/profile";
import { getProfile } from "@/features/panel/profile/repository";

export default async function PanelPage() {
  const user = await requireUser();
  const profile = await getProfile(user.id);

  if (!canSearch(profile)) {
    return (
      <main className="page">
        <div className="card">
        <h1 className="heading">Empieza por tu perfil</h1>
        <p className="note mt-2">
          Indica qué puestos buscas y desde dónde quieres trabajar. Con eso ya se eligen tus ofertas.
        </p>
        <Link href="/panel/perfil" className="btn btn-primary mt-5 inline-flex">Completar mi perfil</Link>
        </div>
      </main>
    );
  }

  const [candidates, hidden] = await Promise.all([
    getCandidates(profile).then((found) => withoutSeen(user.id, found)),
    countHidden(user.id),
  ]);

  return (
    <main className="page">
      <ForYou
        // Al recuperarlas, la lista empieza de cero y olvida las recién ocultas.
        key={hidden}
        userId={user.id}
        candidates={candidates}
        targets={{ titles: profile.targetTitles, families: profile.targetFamilies }}
      />
      {hidden > 0 && (
        <form action={showHiddenOffers} className="note mt-8 flex flex-wrap items-center gap-x-2">
          {hidden === 1 ? "Has ocultado 1 oferta." : `Has ocultado ${hidden} ofertas.`}
          <button className="btn-quiet">Volver a mostrarlas</button>
        </form>
      )}
    </main>
  );
}
