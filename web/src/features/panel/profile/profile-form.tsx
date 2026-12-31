"use client";

import { useActionState, useRef, useState } from "react";

import { ROLE_FAMILIES, ZONES } from "@/lib/job-facets";

import { contactFromCv } from "../cv/contact";
import { Field, FormMessage, SubmitButton } from "../form-controls";
import { Setting, SettingsHeader } from "../setting";
import { updateProfile } from "./actions";
import type { Profile } from "./profile";
import { TagInput } from "./tag-input";

const YEARS = [0, 1, 2, 3, 4, 5, 7, 10, 20];
const yearsLabel = (years: number) =>
  years === 0 ? "Sin experiencia" : years === 1 ? "Hasta 1 año" : years === 20 ? "Cualquiera" : `Hasta ${years} años`;

function Choices({ name, options, selected }: { name: string; options: Record<string, string>; selected: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {Object.entries(options).map(([value, label]) => (
        <label key={value} className="chip">
          <input type="checkbox" name={name} value={value} defaultChecked={selected.includes(value)} />
          {label}
        </label>
      ))}
    </div>
  );
}

type Section = "busqueda" | "datos";
type Props = {
  profile: Profile;
  cvText?: string;
  /** Apartado a la vista. Los dos comparten formulario y se guardan juntos. */
  section?: Section;
  onInvalid: () => void;
};

export function ProfileForm({ profile, cvText, section, onInvalid }: Props) {
  const [state, action] = useActionState(updateProfile, null);
  const form = useRef<HTMLFormElement>(null);
  const [filled, setFilled] = useState<number>();
  const contact = cvText ? contactFromCv(cvText) : {};

  function fillFromCv() {
    let count = 0;
    for (const [name, value] of Object.entries(contact)) {
      const input = form.current?.elements.namedItem(name);
      if (input instanceof HTMLInputElement && !input.value) {
        input.value = value;
        count += 1;
      }
    }
    setFilled(count);
  }

  return (
    // React vacía el formulario tras la acción; la key lo rellena con lo guardado.
    <form ref={form} action={action} key={JSON.stringify(profile)} hidden={!section} className="card" onInvalidCapture={onInvalid}>
      <div hidden={section !== "busqueda"}>
        <SettingsHeader title="Qué buscas">Con esto se eligen y se ordenan tus ofertas.</SettingsHeader>
        <Setting title="Puestos" hint="Con tus palabras. Vale cualquier profesión.">
          <TagInput label="Puestos" name="targetTitles" initial={profile.targetTitles} placeholder="Escribe un puesto y pulsa Intro" />
        </Setting>
        <Setting title="Áreas" hint="Añade ofertas parecidas aunque el título sea otro.">
          <Choices name="targetFamilies" options={ROLE_FAMILIES} selected={profile.targetFamilies} />
        </Setting>
        <Setting title="Dónde" hint="«Por confirmar»: es remota, pero no aclara si vale desde España.">
          <Choices name="zones" options={ZONES} selected={profile.zones} />
        </Setting>
        <Setting title="Experiencia que piden" hint="Se ocultan las que exigen más.">
          <select className="input sm:max-w-60" name="maxYears" aria-label="Experiencia que piden" defaultValue={profile.maxYears}>
            {[...new Set([...YEARS, profile.maxYears])].sort((a, b) => a - b).map((years) => (
              <option key={years} value={years}>{yearsLabel(years)}</option>
            ))}
          </select>
        </Setting>
        <Setting title="No quiero ver" hint="Empresas o palabras del título. En las de LinkedIn, también ciudades.">
          <TagInput label="No quiero ver" name="excludedTerms" initial={profile.excludedTerms} placeholder="Una empresa o una palabra" />
        </Setting>
      </div>

      <div hidden={section !== "datos"}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <SettingsHeader title="Tus datos">
            Los tendrás a mano para copiarlos al presentar una solicitud. No pongas tu DNI ni datos bancarios.
          </SettingsHeader>
          {Object.keys(contact).length > 0 && (
            <button type="button" className="btn" onClick={fillFromCv}>Rellenar con mi CV</button>
          )}
        </div>
        {filled !== undefined && (
          <p role="status" className="note mt-3">
            {filled > 0 ? "Rellenado con tu CV. Revísalo y guarda." : "No hay nada nuevo que añadir desde tu CV."}
          </p>
        )}
        <Setting title="Contacto">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre y apellidos" name="fullName" autoComplete="name" defaultValue={profile.fullName} />
            <Field label="Titular profesional" name="headline" placeholder="Data Engineer" defaultValue={profile.headline} />
            <Field label="Correo" name="email" type="email" autoComplete="email" defaultValue={profile.email} />
            <Field label="Teléfono" name="phone" type="tel" autoComplete="tel" defaultValue={profile.phone} />
            <Field label="Ciudad" name="city" autoComplete="address-level2" defaultValue={profile.city} />
          </div>
        </Setting>
        <Setting title="Enlaces">
          <div className="grid gap-4">
            <Field label="LinkedIn" name="linkedinUrl" inputMode="url" placeholder="linkedin.com/in/…" defaultValue={profile.linkedinUrl} />
            <Field label="GitHub" name="githubUrl" inputMode="url" placeholder="github.com/…" defaultValue={profile.githubUrl} />
            <Field label="Web o portfolio" name="websiteUrl" inputMode="url" defaultValue={profile.websiteUrl} />
          </div>
        </Setting>
        <Setting title="Condiciones" hint="Lo que suelen preguntar en los formularios.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Expectativa salarial" name="salaryExpectation" defaultValue={profile.salaryExpectation} />
            <Field label="Preaviso" name="noticePeriod" placeholder="15 días" defaultValue={profile.noticePeriod} />
            <Field label="Permiso de trabajo" name="workPermit" placeholder="Ciudadanía de la UE" defaultValue={profile.workPermit} />
          </div>
        </Setting>
      </div>

      <div className="setting-actions">
        <SubmitButton>Guardar cambios</SubmitButton>
        {state && <FormMessage ok={state.ok}>{state.message}</FormMessage>}
      </div>
    </form>
  );
}
