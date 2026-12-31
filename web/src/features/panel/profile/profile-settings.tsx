"use client";

import { useEffect, useState } from "react";

import { AccountSection } from "../account/account-section";
import { CvSection } from "../cv/cv-section";
import { activeCv, type CvLibrary } from "../cv/cv-library";
import { loadLibrary } from "../cv/cv-store";
import { MailSection } from "../mail/mail-section";
import type { MailConnection } from "../mail/repository";
import { AnswersSection } from "./answers-section";
import type { Profile, SavedAnswer } from "./profile";
import { ProfileForm } from "./profile-form";

type Props = {
  user: { id: string; username: string };
  profile: Profile;
  answers: SavedAnswer[];
  connection: MailConnection | null;
  siteUrl?: string;
};
type Tab = "busqueda" | "cv" | "datos" | "respuestas" | "gmail" | "cuenta";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function ProfileSettings({ user, profile, answers, connection, siteUrl }: Props) {
  const [tab, setTab] = useState<Tab>("busqueda");
  // undefined mientras se lee el almacenamiento del navegador.
  const [library, setLibrary] = useState<CvLibrary>();
  useEffect(() => {
    void loadLibrary(user.id).then(setLibrary);
  }, [user.id]);

  const { targetTitles, targetFamilies } = profile;
  const search = targetTitles.length > 0
    ? plural(targetTitles.length, "puesto", "puestos")
    : targetFamilies.length > 0 && plural(targetFamilies.length, "área", "áreas");
  // `missing` marca lo que hace falta para que las recomendaciones funcionen.
  const tabs: { id: Tab; label: string; status: string; missing?: boolean }[] = [
    { id: "busqueda", label: "Qué buscas", status: search || "Sin rellenar", missing: !search },
    { id: "cv", label: "CV", status: !library ? "" : library.cvs.length > 0 ? plural(library.cvs.length, "guardado", "guardados") : "Sin añadir", missing: library?.cvs.length === 0 },
    { id: "datos", label: "Tus datos", status: profile.fullName ? "Rellenados" : "Sin rellenar" },
    { id: "respuestas", label: "Respuestas", status: answers.length > 0 ? plural(answers.length, "guardada", "guardadas") : "Ninguna" },
    { id: "gmail", label: "Gmail", status: connection?.lastUsedAt ? "Conectado" : "Sin conectar" },
    { id: "cuenta", label: "Cuenta", status: user.username },
  ];

  return (
    <div className="settings">
      <nav aria-label="Apartados del perfil" className="settings-nav">
        {tabs.map(({ id, label, status, missing }) => (
          <button key={id} type="button" aria-current={tab === id ? "true" : undefined} onClick={() => setTab(id)}>
            <span>{label}</span>
            <small className={missing ? "settings-missing" : undefined}>{status}</small>
          </button>
        ))}
      </nav>

      {/* Ocultos en vez de desmontados: cambiar de apartado no borra lo escrito. */}
      <div className="min-w-0">
        <ProfileForm
          profile={profile}
          cvText={library && activeCv(library)?.text}
          section={tab === "busqueda" || tab === "datos" ? tab : undefined}
          onInvalid={() => setTab("datos")}
        />
        <div hidden={tab !== "cv"}><CvSection userId={user.id} library={library} onChange={setLibrary} /></div>
        <div hidden={tab !== "respuestas"}><AnswersSection answers={answers} /></div>
        <div hidden={tab !== "gmail"}><MailSection connection={connection} siteUrl={siteUrl} /></div>
        <div hidden={tab !== "cuenta"}><AccountSection userId={user.id} username={user.username} /></div>
      </div>
    </div>
  );
}
