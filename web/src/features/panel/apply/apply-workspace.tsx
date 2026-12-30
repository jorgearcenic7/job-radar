"use client";

import { useState } from "react";

import type { Offer } from "@/features/offers/repository";

import type { Profile, SavedAnswer } from "../profile/profile";
import { ApplicationKit } from "./application-kit";

type ApplyWorkspaceProps = {
  userId: string;
  offer: Offer;
  profile: Profile;
  answers: SavedAnswer[];
  /** Formulario que admite incrustarse; null si hay que abrirlo aparte. */
  formUrl: string | null;
  externalUrl: string | null;
};

export function ApplyWorkspace({ formUrl, externalUrl, ...kit }: ApplyWorkspaceProps) {
  const [tab, setTab] = useState<"form" | "kit">("form");

  return (
    <div>
      {/* En el móvil no caben a la vez: se alternan sin desmontar el formulario. */}
      <div className="mb-4 flex gap-2 lg:hidden" role="group" aria-label="Vista">
        <button type="button" className="chip" aria-pressed={tab === "form"} onClick={() => setTab("form")}>
          Formulario
        </button>
        <button type="button" className="chip" aria-pressed={tab === "kit"} onClick={() => setTab("kit")}>
          Tus datos
        </button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label="Formulario de la empresa" className={tab === "form" ? "" : "hidden lg:block"}>
          {formUrl ? (
            <iframe
              src={formUrl}
              title={`Solicitud de ${kit.offer.title} en ${kit.offer.company}`}
              className="h-[80vh] min-h-[36rem] w-full rounded-2xl border border-slate-200 bg-white"
              referrerPolicy="no-referrer"
              sandbox="allow-forms allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            />
          ) : (
            <div className="card">
              <h2 className="heading">Esta empresa no deja incrustar su formulario</h2>
              <p className="note mt-2">
                Se abre en otra pestaña. Esta página sigue aquí con tus datos listos para copiar.
              </p>
              {externalUrl ? (
                <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-5 inline-flex">
                  Abrir el formulario
                </a>
              ) : (
                <p className="notice-error mt-5">El enlace de la oferta no es seguro y no se muestra.</p>
              )}
            </div>
          )}
          {formUrl && externalUrl && (
            <p className="note mt-3">
              ¿No carga?{" "}
              <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="link">
                Ábrelo en otra pestaña
              </a>
            </p>
          )}
        </section>

        <div className={tab === "kit" ? "" : "hidden lg:block"}>
          <ApplicationKit {...kit} />
        </div>
      </div>
    </div>
  );
}
