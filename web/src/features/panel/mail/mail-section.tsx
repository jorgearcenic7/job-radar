"use client";

import { useState, useTransition } from "react";

import { CopyButton } from "../apply/copy-button";
import { FormMessage } from "../form-controls";
import { Setting, SettingsHeader } from "../setting";
import { startMailConnection, stopMailConnection } from "./actions";
import { gmailScript } from "./gmail-script";
import type { MailConnection } from "./repository";

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Madrid" });

export function MailSection({ connection, siteUrl }: { connection: MailConnection | null; siteUrl?: string }) {
  const [script, setScript] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const connect = () =>
    startTransition(async () => {
      try {
        const token = await startMailConnection();
        setScript(gmailScript({ endpoint: `${siteUrl ?? window.location.origin}/panel/correo`, token }));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    });

  return (
    <section className="card grid gap-5">
      <SettingsHeader title="Gmail">
        Un script tuyo, dentro de tu cuenta de Google, revisa tu correo cada hora.
      </SettingsHeader>
      <div>
        <Setting title="Tus candidaturas al día">
          <p className="text-sm leading-6">Lee las respuestas de las empresas y mueve cada candidatura a su estado.</p>
        </Setting>
        <Setting title="Alertas de LinkedIn">
          <p className="text-sm leading-6">Sus ofertas aparecen en «Para ti», con las demás.</p>
        </Setting>
        <Setting title="Aviso de ofertas nuevas">
          <p className="text-sm leading-6">Te escribe cuando el radar encuentra algo que encaja contigo.</p>
        </Setting>
        <Setting title="Qué se guarda">
          <p className="text-sm leading-6">El principio de cada correo se envía para clasificarlo; solo se guardan la fecha, el asunto y el resultado.</p>
        </Setting>
      </div>

      {connection && !script && (
        <p className="text-sm">
          {connection.lastUsedAt
            ? `Última conexión: ${dateFormat.format(new Date(connection.lastUsedAt))}.`
            : "Código creado, pero todavía no se ha conectado."}{" "}
          Si desconectas, borra también el proyecto de Apps Script.
        </p>
      )}

      {script && (
        <>
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-6">
            <li>
              Copia el código. Incluye una clave personal y no se volverá a mostrar.
              <span className="block"><CopyButton value={script} label="el código" /></span>
            </li>
            <li>
              Abre{" "}
              <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener noreferrer" className="link">
                un proyecto nuevo de Apps Script
              </a>
              , borra lo que haya, pega el código y guarda.
            </li>
            <li>Elige la función <strong>activar</strong> y pulsa Ejecutar.</li>
            <li>
              Google avisará de que la aplicación no está verificada y pedirá acceso a tu correo:
              es tu propio script. El permiso que pide permite más, pero el código solo lee y te escribe a ti.
            </li>
          </ol>
          <textarea className="input min-h-40 font-mono text-xs" readOnly value={script} aria-label="Código del script" spellCheck={false} />
        </>
      )}

      {failed && <FormMessage ok={false}>No se pudo crear la conexión. Vuelve a intentarlo.</FormMessage>}
      <div className="flex flex-wrap items-center gap-4">
        {!script && (
          <button type="button" className={connection ? "btn" : "btn btn-primary"} disabled={pending} onClick={connect}>
            {connection ? "Crear un código nuevo" : "Conectar Gmail"}
          </button>
        )}
        {connection && (
          <button type="button" className="btn-quiet" disabled={pending} onClick={() => startTransition(async () => { await stopMailConnection(); setScript(undefined); })}>
            Desconectar
          </button>
        )}
      </div>
    </section>
  );
}
