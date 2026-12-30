import Link from "next/link";

import { chooseAlerts } from "@/features/panel/alerts/alert-offer";
import { AlertList } from "@/features/panel/alerts/alert-list";
import { getAlerts } from "@/features/panel/alerts/repository";
import { requireUser } from "@/features/panel/auth/session";
import { ForYou } from "@/features/panel/for-you/for-you";
import { showHiddenOffers } from "@/features/panel/for-you/actions";
import { countHidden, getSeen, withoutSeen } from "@/features/panel/for-you/hidden-offers";
import { getRatings } from "@/features/panel/for-you/ratings";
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

  const [found, seen, hidden, alerts, ratings] = await Promise.all([
    getCandidates(profile),
    getSeen(user.id),
    countHidden(user.id),
    getAlerts(user.id),
    getRatings(user.id),
  ]);
  const targets = { titles: profile.targetTitles, families: profile.targetFamilies };

  return (
    <main className="page">
      <ForYou
        userId={user.id}
        candidates={withoutSeen(found, seen)}
        targets={targets}
        ratings={ratings}
      >
        <AlertList
          offers={chooseAlerts(alerts, {
            seen: [...seen, ...found],
            excludedTerms: profile.excludedTerms,
            targets,
          })}
        />
      </ForYou>
      {hidden > 0 && (
        <form action={showHiddenOffers} className="note mt-8 flex flex-wrap items-center gap-x-2">
          {hidden === 1 ? "Has ocultado 1 oferta." : `Has ocultado ${hidden} ofertas.`}
          <button className="btn-quiet">Volver a mostrarlas</button>
        </form>
      )}
    </main>
  );
}
