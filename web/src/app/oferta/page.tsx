import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import { CompanyLink } from "@/components/company-link";
import { JobBoardCredit } from "@/components/job-board-credit";
import { describeYears, OfferFacts } from "@/components/offer-facts";
import { radarOfferHref, readRadarOfferKey } from "@/features/ats/presentation/radar-offer";
import { OfferDescription } from "@/features/offers/offer-description";
import { getOffer } from "@/features/offers/repository";
import { requestedSkills } from "@/features/offers/requested";
import { panelOfferHref } from "@/features/panel/apply/application-form";
import { visitor } from "@/features/panel/auth/session";
import { describeDate } from "@/lib/dates";
import { safeExternalUrl } from "@/lib/urls";

type Params = PageProps<"/oferta">;

// Título y página leen la misma oferta: una sola consulta por petición.
const findOffer = cache(async (source: string, job: string) => getOffer({ source, job }));

async function offerOf(searchParams: Params["searchParams"]) {
  const key = readRadarOfferKey(await searchParams);
  const offer = key && (await findOffer(key.source, key.job));
  return offer ? { key, offer } : null;
}

export async function generateMetadata({ searchParams }: Params): Promise<Metadata> {
  const found = await offerOf(searchParams);
  return found ? { title: `${found.offer.title} en ${found.offer.company} · Job Radar` } : {};
}

function Skills({ title, labels }: { title: string; labels: string[] }) {
  if (labels.length === 0) return null;

  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {labels.map((label) => <li key={label} className="tag whitespace-normal">{label}</li>)}
      </ul>
    </div>
  );
}

export default async function OfferPage({ searchParams }: Params) {
  const found = await offerOf(searchParams);
  if (!found) notFound();
  const { key, offer } = found;

  const signedIn = Boolean(await visitor());
  const { needed, preferred } = requestedSkills(offer.description);
  const externalUrl = safeExternalUrl(offer.url);

  return (
    <main className="page">
      <Link href="/" className="btn-quiet -ml-1 px-1">← Ofertas</Link>

      <header className="mt-3 grid gap-3">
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
      </header>

      <div className="mt-6 flex flex-wrap gap-3">
        {signedIn && offer.active && (
          <Link href={panelOfferHref(key.source, key.job)} prefetch={false} className="btn btn-primary">
            Preparar solicitud
          </Link>
        )}
        <Link href={radarOfferHref(key.source, key.job)} prefetch={false} className={`btn ${signedIn ? "" : "btn-primary"}`}>
          Comparar con mi CV
        </Link>
        {externalUrl && (
          <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="btn">
            Ver en la web de la empresa
          </a>
        )}
      </div>

      {!offer.active && (
        <p role="status" className="notice-warn mt-6">
          Esta oferta ya no aparece en la web de la empresa. Puede que hayan cerrado el proceso.
        </p>
      )}

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <section className="card order-2 lg:order-1" aria-labelledby="description-heading">
          <h2 id="description-heading" className="heading mb-4">Descripción</h2>
          {offer.description.trim() ? (
            <OfferDescription text={offer.description} />
          ) : (
            <p className="note">La fuente no publica la descripción. Consúltala en la web de la empresa.</p>
          )}
        </section>

        <aside className="card order-1 grid gap-5 lg:sticky lg:top-[84px] lg:order-2" aria-labelledby="requested-heading">
          <h2 id="requested-heading" className="heading">Qué piden</h2>
          {needed.length + preferred.length === 0 ? (
            <p className="note">La descripción no nombra conocimientos que Job Radar reconozca.</p>
          ) : (
            <>
              <Skills title="Necesario" labels={needed} />
              <Skills title="Deseable" labels={preferred} />
            </>
          )}
          <p className="note">En el radar: {describeDate(offer.firstSeenAt, new Date()).toLowerCase()}.</p>
        </aside>
      </div>
    </main>
  );
}
