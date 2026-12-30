import Link from "next/link";
import { notFound } from "next/navigation";

import { CompanyLink } from "@/components/company-link";
import { JobBoardCredit } from "@/components/job-board-credit";
import { describeYears, OfferFacts } from "@/components/offer-facts";
import { readRadarOfferKey } from "@/features/ats/presentation/radar-offer";
import { getOffer } from "@/features/offers/repository";
import { findStatus } from "@/features/panel/applications/repository";
import { embeddedFormUrl, panelOfferHref } from "@/features/panel/apply/application-form";
import { ApplyWorkspace } from "@/features/panel/apply/apply-workspace";
import { TrackButtons } from "@/features/panel/apply/track-buttons";
import { requireUser } from "@/features/panel/auth/session";
import { getAnswers, getProfile } from "@/features/panel/profile/repository";
import { offerHref } from "@/lib/offer-link";
import { safeExternalUrl } from "@/lib/urls";

export default async function OfferPage({ searchParams }: PageProps<"/panel/oferta">) {
  const key = readRadarOfferKey(await searchParams);
  const user = await requireUser(key ? panelOfferHref(key.source, key.job) : undefined);
  const offer = key && (await getOffer(key));
  if (!offer) notFound();

  const [profile, answers, status] = await Promise.all([
    getProfile(user.id),
    getAnswers(user.id),
    findStatus(user.id, key.source, key.job),
  ]);
  return (
    <main className="page grid grid-cols-[minmax(0,1fr)] gap-6">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid min-w-0 gap-2">
          <p className="flex items-center gap-2 text-sm font-semibold text-muted">
            <CompanyLink name={offer.company} />
            <JobBoardCredit source={key.source} />
          </p>
          <h1 className="page-title">{offer.title}</h1>
          <OfferFacts
            locations={offer.location ? [offer.location] : []}
            years={describeYears(offer.minYears)}
            salary={offer.salary}
          />
          <Link href={offerHref(key)} className="link justify-self-start text-sm">Leer la oferta</Link>
        </div>
        <TrackButtons source={key.source} job={key.job} status={status} />
      </header>

      {!offer.active && (
        <p role="status" className="notice-warn">
          Esta oferta ya no aparece en la web de la empresa. Puede que hayan cerrado el proceso.
        </p>
      )}
      {offer.zones.includes("remote_unconfirmed") && (
        <p role="status" className="notice-warn">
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
