import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { IntentLink } from "@/components/intent-link";
import { describeYears, OfferFacts } from "@/components/offer-facts";
import { compactName, readCompanyName } from "@/features/company/name";
import { PublicFacts } from "@/features/company/public-facts";
import { getCompanyOffers, type CompanyOffers } from "@/features/company/repository";
import { reviewLinks } from "@/features/company/reviews";
import { STATUSES } from "@/features/panel/applications/application";
import { getApplications } from "@/features/panel/applications/repository";
import { visitor } from "@/features/panel/auth/session";
import { offerHref } from "@/lib/offer-link";

type Params = PageProps<"/empresa">;

const NO_OFFERS: CompanyOffers = { openings: 0, offers: [], salaries: [], about: null, benefits: [] };

export async function generateMetadata({ searchParams }: Params): Promise<Metadata> {
  const name = readCompanyName((await searchParams).nombre);
  return name ? { title: `${name} · Job Radar` } : {};
}

function Openings({ company, openings, offers }: { company: string } & Pick<CompanyOffers, "openings" | "offers">) {
  return (
    <section aria-labelledby="openings-heading">
      <h2 id="openings-heading" className="heading mb-4">Ofertas abiertas</h2>
      {offers.length === 0 ? (
        <p className="note">Ahora mismo no tiene ninguna en el radar.</p>
      ) : (
        <ul className="offer-list">
          {offers.map(({ source, job, title, locations, minYears }) => (
            <li key={`${source}:${job}`} className="offer-row">
              <div className="grid min-w-0 gap-1.5">
                <h3 className="offer-title">
                  <IntentLink href={offerHref({ source, job })} className="offer-link">{title}</IntentLink>
                </h3>
                <OfferFacts locations={locations} years={describeYears(minYears)} salary={null} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {openings > offers.length && (
        <Link href={`/?${new URLSearchParams({ company, country: "" })}`} className="btn mt-4">
          Ver todas
        </Link>
      )}
    </section>
  );
}

function Salaries({ salaries }: Pick<CompanyOffers, "salaries">) {
  return (
    <section className="card" aria-labelledby="salaries-heading">
      <h2 id="salaries-heading" className="heading">Sueldos</h2>
      {salaries.length === 0 ? (
        <p className="note mt-1">No ha publicado el sueldo en ninguna de sus ofertas.</p>
      ) : (
        <>
          <p className="note mt-1">Los que ha publicado en sus ofertas. Cambian según el país y el puesto.</p>
          <ul className="mt-3 divide-y divide-slate-200">
            {salaries.map(({ title, salary, location, active }) => (
              <li key={`${title}:${salary}`} className="py-3 text-sm last:pb-0">
                <p className="font-semibold break-words">{salary}</p>
                <p className="mt-0.5 break-words text-slate-600">
                  {[title, location, active ? null : "oferta cerrada"].filter(Boolean).join(", ")}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Benefits({ benefits }: Pick<CompanyOffers, "benefits">) {
  return (
    <section className="card" aria-labelledby="benefits-heading">
      <h2 id="benefits-heading" className="heading">Beneficios</h2>
      {benefits.length === 0 ? (
        <p className="note mt-1">Sus ofertas no los detallan.</p>
      ) : (
        <>
          <p className="note mt-1">Copiados de sus ofertas. Confírmalos para tu país.</p>
          <ul className="mt-3 grid list-disc gap-2 pl-5 text-sm leading-6 marker:text-slate-400">
            {benefits.map((benefit) => <li key={benefit} className="break-words">{benefit}</li>)}
          </ul>
        </>
      )}
    </section>
  );
}

function Reviews({ company }: { company: string }) {
  return (
    <section className="card" aria-labelledby="reviews-heading">
      <h2 id="reviews-heading" className="heading">Opiniones</h2>
      <p className="note mt-1">
        Job Radar no puede copiar las de otras webs. Estos enlaces buscan la empresa en cada una.
      </p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {reviewLinks(company).map(({ name, url }) => (
          <li key={name}>
            <a href={url} target="_blank" rel="noopener noreferrer" className="btn">{name}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function YourApplications({ userId, company }: { userId: string; company: string }) {
  const own = (await getApplications(userId)).filter(
    (application) => compactName(application.company) === compactName(company),
  );
  if (own.length === 0) return null;

  return (
    <section className="card" aria-labelledby="own-heading">
      <h2 id="own-heading" className="heading">Tus candidaturas aquí</h2>
      <ul className="mt-2 divide-y divide-slate-200">
        {own.map(({ id, title, status }) => (
          <li key={id} className="flex items-baseline justify-between gap-3 py-3 text-sm last:pb-0">
            <span className="min-w-0 font-semibold break-words">{title}</span>
            <span className="shrink-0 text-slate-600">{STATUSES[status]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function CompanyPage({ searchParams }: Params) {
  const company = readCompanyName((await searchParams).nombre);
  if (!company) notFound();

  const [found, user] = await Promise.all([getCompanyOffers(company), visitor()]);
  // Sin sesión solo existen las del radar; con ella, también las de tus alertas.
  if (!found && !user) notFound();
  const { openings, offers, salaries, about, benefits } = found ?? NO_OFFERS;

  return (
    <main className="page">
      <h1 className="page-title">{company}</h1>

      <section className="card mt-6" aria-labelledby="what-heading">
        <h2 id="what-heading" className="heading mb-3">Qué es</h2>
        <Suspense fallback={<p className="note" role="status">Buscando datos de la empresa…</p>}>
          <PublicFacts company={company} about={about} />
        </Suspense>
      </section>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
          <Openings company={company} openings={openings} offers={offers} />
          <Benefits benefits={benefits} />
        </div>
        <div className="grid gap-6">
          {user && <YourApplications userId={user.id} company={company} />}
          <Salaries salaries={salaries} />
          <Reviews company={company} />
        </div>
      </div>
    </main>
  );
}
