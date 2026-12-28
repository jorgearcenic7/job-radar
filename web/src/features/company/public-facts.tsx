import type { ReactNode } from "react";

import { getPublicProfile } from "./public-profile";

const numberFormat = new Intl.NumberFormat("es");

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[13px] text-slate-600">{label}</dt>
      <dd className="mt-0.5 font-semibold break-words">{children}</dd>
    </div>
  );
}

/** Qué es la empresa, según Wikipedia y Wikidata. Llega después que el resto. */
export async function PublicFacts({ company, about }: { company: string; about: string | null }) {
  const profile = await getPublicProfile(company);
  if (!profile) {
    return about ? <About text={about} /> : (
      <p className="note">No hay una descripción pública fiable de esta empresa. Búscala en los enlaces de más abajo.</p>
    );
  }

  const { article, summary, employees, founded, headquarters, industry, website } = profile;
  return (
    <div className="grid gap-6">
      {article ? (
        <p className="max-w-[70ch] text-[15px] leading-7">{article.text}</p>
      ) : summary && (
        <p className="max-w-[70ch] text-[15px] leading-7 first-letter:uppercase">{summary}.</p>
      )}
      {(employees || founded || headquarters || industry || website) && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3 lg:grid-cols-5">
          {employees && (
            <Fact label={employees.year ? `Empleados en ${employees.year}` : "Empleados"}>
              {numberFormat.format(employees.count)}
            </Fact>
          )}
          {industry && <Fact label="Sector"><span className="block first-letter:uppercase">{industry}</span></Fact>}
          {headquarters && <Fact label="Sede">{headquarters}</Fact>}
          {founded && <Fact label="Fundada en">{founded}</Fact>}
          {website && (
            <Fact label="Web">
              <a href={website} target="_blank" rel="noopener noreferrer" className="link">
                {new URL(website).hostname.replace(/^www\./, "")}
              </a>
            </Fact>
          )}
        </dl>
      )}
      {about && !article && <About text={about} />}
      <p className="text-[13px] text-slate-600">
        Datos de{" "}
        <a href={`https://www.wikidata.org/wiki/${profile.id}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Wikidata</a>
        {article && (
          <>
            {" "}y texto de{" "}
            <a href={article.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Wikipedia</a>,
            con licencia CC BY-SA
          </>
        )}
        . Pueden no estar al día.
      </p>
    </div>
  );
}

function About({ text }: { text: string }) {
  return (
    <div>
      <h3 className="text-sm font-semibold">Cómo se presenta en sus ofertas</h3>
      <p className="mt-1.5 max-w-[70ch] text-[15px] leading-7 text-slate-700">{text}</p>
    </div>
  );
}
