"use client";

import Link from "next/link";

import type { Profile, SavedAnswer } from "../profile/profile";
import { AnswerDraft } from "./answer-draft";
import { CopyButton } from "./copy-button";
import type { Offer } from "./repository";

type ApplicationKitProps = {
  userId: string;
  offer: Offer;
  profile: Profile;
  answers: SavedAnswer[];
};

function profileFields(profile: Profile): [string, string][] {
  const [firstName = "", ...lastNames] = profile.fullName.split(/\s+/);
  const fields: [string, string][] = [
    ["Nombre", firstName],
    ["Apellidos", lastNames.join(" ")],
    ["Correo", profile.email],
    ["Teléfono", profile.phone],
    ["Ciudad", profile.city],
    ["LinkedIn", profile.linkedinUrl],
    ["GitHub", profile.githubUrl],
    ["Web", profile.websiteUrl],
    ["Salario", profile.salaryExpectation],
    ["Preaviso", profile.noticePeriod],
    ["Permiso de trabajo", profile.workPermit],
  ];
  return fields.filter(([, value]) => value);
}

export function ApplicationKit({ userId, offer, profile, answers }: ApplicationKitProps) {
  const fields = profileFields(profile);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <section className="panel-card" aria-labelledby="kit-heading">
        <h2 id="kit-heading" className="panel-heading">Tus datos</h2>
        {fields.length > 0 ? (
          <dl className="mt-3 divide-y divide-slate-200">
            {fields.map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3 py-1.5">
                <div className="min-w-0">
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="truncate text-sm font-medium">{value}</dd>
                </div>
                <CopyButton value={value} label={label.toLowerCase()} />
              </div>
            ))}
          </dl>
        ) : (
          <p className="panel-note mt-2">
            <Link href="/panel/perfil" className="font-semibold text-emerald-800 underline underline-offset-2">
              Completa tu perfil
            </Link>{" "}
            para tener aquí tus datos listos.
          </p>
        )}
      </section>

      {answers.length > 0 && (
        <section className="panel-card" aria-labelledby="answers-heading">
          <h2 id="answers-heading" className="panel-heading">Tus respuestas</h2>
          <div className="mt-2 divide-y divide-slate-200">
            {answers.map(({ id, question, answer }) => (
              <details key={id} className="py-2">
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">{question}</summary>
                <p className="text-sm leading-6 break-words whitespace-pre-line text-slate-600">{answer}</p>
                <CopyButton value={answer} label={`la respuesta a «${question}»`} />
              </details>
            ))}
          </div>
        </section>
      )}

      <AnswerDraft userId={userId} offer={offer} />
    </div>
  );
}
