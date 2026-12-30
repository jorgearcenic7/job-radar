"use client";

import Link from "next/link";

import type { Offer } from "@/features/offers/repository";

import type { Profile, SavedAnswer } from "../profile/profile";
import { Assistant } from "../assistant/assistant";
import { CopyButton } from "./copy-button";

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
      <section className="card" aria-labelledby="kit-heading">
        <h2 id="kit-heading" className="heading">Tus datos</h2>
        {fields.length > 0 ? (
          <ul className="mt-3 divide-y divide-slate-200">
            {fields.map(([label, value]) => (
              <li key={label} className="flex items-center justify-between gap-3 py-1.5">
                <div className="min-w-0">
                  <p className="text-xs text-muted">{label}</p>
                  <p className="truncate text-sm font-medium">{value}</p>
                </div>
                <CopyButton value={value} label={label.toLowerCase()} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="note mt-2">
            <Link href="/panel/perfil" className="link">
              Completa tu perfil
            </Link>{" "}
            para tener aquí tus datos listos.
          </p>
        )}
      </section>

      {answers.length > 0 && (
        <section className="card" aria-labelledby="answers-heading">
          <h2 id="answers-heading" className="heading">Tus respuestas</h2>
          <div className="mt-2 divide-y divide-slate-200">
            {answers.map(({ id, question, answer }) => (
              <details key={id} className="py-2">
                <summary className="flex cursor-pointer items-center text-sm font-semibold">{question}</summary>
                <p className="text-sm leading-6 break-words whitespace-pre-line text-slate-600">{answer}</p>
                <CopyButton value={answer} label={`la respuesta a «${question}»`} />
              </details>
            ))}
          </div>
        </section>
      )}

      <Assistant userId={userId} offer={offer} />
    </div>
  );
}
