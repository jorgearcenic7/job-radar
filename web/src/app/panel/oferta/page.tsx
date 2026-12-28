import Link from "next/link";
import { notFound } from "next/navigation";

import { JobBoardCredit } from "@/components/job-board-credit";
import { radarOfferHref, readRadarOfferKey } from "@/features/ats/presentation/radar-offer";
import { findStatus } from "@/features/panel/applications/repository";
import { embeddedFormUrl } from "@/features/panel/apply/application-form";
import { ApplyWorkspace } from "@/features/panel/apply/apply-workspace";
import { getOffer } from "@/features/panel/apply/repository";
import { TrackButtons } from "@/features/panel/apply/track-buttons";
import { requireUser } from "@/features/panel/auth/session";
import { getAnswers, getProfile } from "@/features/panel/profile/repository";
import { safeExternalUrl } from "@/lib/urls";

export default async function OfferPage({ searchParams }: PageProps<"/panel/oferta">) {
  const user = await requireUser();
  const key = readRadarOfferKey(await searchParams);
  const offer = key && (await getOffer(key));
  if (!offer) notFound();

  const [profile, answers, status] = await Promise.all([
    getProfile(user.id),
    getAnswers(user.id),
    findStatus(user.id, key.source, key.job),
  ]);
  const details = [
    offer.location || "Ubicación no indicada",
    offer.minYears !== null && `${offer.minYears} ${offer.minYears === 1 ? "año" : "años"} mínimo`,
    offer.salary,
  ].filter(Boolean);

  return (
    <main className="grid gap-6">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-2">
            <span className="company-name">{offer.company}</span>
            <JobBoardCredit source={key.source} />
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{offer.title}</h1>
          <p className="mt-2 text-sm text-slate-500">{details.join(" · ")}</p>
          <Link
            href={radarOfferHref(key.source, key.job)}
            prefetch={false}
            className="mt-3 inline-block text-sm font-semibold text-emerald-800 underline underline-offset-2"
          >
            Comparar con mi CV
          </Link>
        </div>
        <TrackButtons source={key.source} job={key.job} status={status} />
      </header>

      {!offer.active && (
        <p role="status" className="ats-detail-notice">
          Esta oferta ya no aparece en la web de la empresa. Puede que hayan cerrado el proceso.
        </p>
      )}
      {offer.zones.includes("remote_unconfirmed") && (
        <p role="status" className="ats-detail-notice">
          La oferta es remota pero no indica países. Confirma que contratan desde España antes de
          dedicarle tiempo.
        </p>
      )}

      <ApplyWorkspace
        userId={user.id}
        offer={offer}
        profile={profile}
        answers={answers}
        formUrl={embeddedFormUrl(offer.url)}
        externalUrl={safeExternalUrl(offer.url)}
      />
    </main>
  );
}
