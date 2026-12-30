"use client";

import { useActionState } from "react";

import { ROLE_FAMILIES, ZONES } from "@/lib/job-facets";

import { Field, FormMessage, SubmitButton } from "../form-controls";
import { updateProfile } from "./actions";
import type { Profile } from "./profile";

function Choices({
  legend,
  name,
  options,
  selected,
}: {
  legend: string;
  name: string;
  options: Record<string, string>;
  selected: readonly string[];
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-[13px] font-semibold text-slate-700">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {Object.entries(options).map(([value, label]) => (
          <label key={value} className="chip">
            <input type="checkbox" name={name} value={value} defaultChecked={selected.includes(value)} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action] = useActionState(updateProfile, null);

  return (
    // React vacía el formulario tras la acción; la key lo rellena con lo guardado.
    <form action={action} key={JSON.stringify(profile)} className="grid gap-6">
      <section className="card grid gap-6">
        <div>
          <h2 className="heading">Qué buscas</h2>
          <p className="note mt-1">
            Con esto se eligen tus ofertas. Escribe los puestos con tus palabras: valen para
            cualquier profesión.
          </p>
        </div>
        <label className="field">
          Puestos, uno por línea
          <textarea
            className="input min-h-28"
            name="targetTitles"
            defaultValue={profile.targetTitles.join("\n")}
            placeholder={"Data Engineer\nForward Deployed Engineer"}
          />
        </label>
        <Choices legend="Tipos de puesto" name="targetFamilies" options={ROLE_FAMILIES} selected={profile.targetFamilies} />
        <Choices legend="Desde dónde" name="zones" options={ZONES} selected={profile.zones} />
        <div className="max-w-60">
          <Field
            label="Máximo de años que te pueden pedir"
            name="maxYears"
            type="number"
            min={0}
            max={20}
            defaultValue={profile.maxYears}
          />
        </div>
        <label className="field">
          Lo que no quieres ver, uno por línea
          <textarea
            className="input min-h-24"
            name="excludedTerms"
            defaultValue={profile.excludedTerms.join("\n")}
            placeholder={"Nombre de una empresa\nPower BI"}
          />
          <span className="font-normal text-slate-500">
            Empresas o palabras del título. En las ofertas de LinkedIn también vale una ciudad.
          </span>
        </label>
      </section>

      <section className="card grid gap-6">
        <div>
          <h2 className="heading">Tus datos para las solicitudes</h2>
          <p className="note mt-1">
            Se guardan en tu cuenta para copiarlos al rellenar un formulario. No escribas aquí tu
            DNI ni datos bancarios.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Nombre y apellidos" name="fullName" autoComplete="name" defaultValue={profile.fullName} />
          <Field label="Titular profesional" name="headline" defaultValue={profile.headline} />
          <Field label="Correo" name="email" type="email" autoComplete="email" defaultValue={profile.email} />
          <Field label="Teléfono" name="phone" type="tel" autoComplete="tel" defaultValue={profile.phone} />
          <Field label="Ciudad" name="city" defaultValue={profile.city} />
          <Field label="LinkedIn" name="linkedinUrl" inputMode="url" defaultValue={profile.linkedinUrl} />
          <Field label="GitHub" name="githubUrl" inputMode="url" defaultValue={profile.githubUrl} />
          <Field label="Web o portfolio" name="websiteUrl" inputMode="url" defaultValue={profile.websiteUrl} />
          <Field label="Expectativa salarial" name="salaryExpectation" defaultValue={profile.salaryExpectation} />
          <Field label="Preaviso" name="noticePeriod" defaultValue={profile.noticePeriod} />
          <Field label="Permiso de trabajo" name="workPermit" defaultValue={profile.workPermit} />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton>Guardar perfil</SubmitButton>
        {state && <FormMessage ok={state.ok}>{state.message}</FormMessage>}
      </div>
    </form>
  );
}
