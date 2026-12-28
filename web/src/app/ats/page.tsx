import type { Metadata } from "next";
import { AtsWorkspace } from "@/features/ats/presentation/ats-workspace";
import { readRadarOfferKey, type RadarOffer } from "@/features/ats/presentation/radar-offer";
import { currentUser } from "@/features/panel/auth/session";
import { getRadarOfferForAts } from "@/lib/jobs";

import "./ats.css";

export const metadata: Metadata = {
  title: "Analiza tu CV · Job Radar",
  description: "Compara tu CV con una oferta y revisa sus requisitos de forma local.",
};

export default async function AtsPage({ searchParams }: PageProps<"/ats">) {
  const params = await searchParams;
  const key = readRadarOfferKey(params);
  let offer: RadarOffer | null = null;
  let offerNotice: string | undefined;

  if (key) {
    try {
      offer = await getRadarOfferForAts(key);
      if (!offer) offerNotice = "La oferta ya no está disponible en el radar. Puedes pegar su descripción.";
    } catch (error) {
      console.error("ats_radar_offer_unavailable", error instanceof Error ? error.name : "unknown");
      offerNotice = "No se pudo cargar la oferta del radar. Pega la descripción para continuar.";
    }
  } else if (params.source !== undefined || params.job !== undefined) {
    offerNotice = "El enlace de la oferta está incompleto. Puedes pegar la descripción.";
  }

  return (
    <main className="page">
      <h1 className="page-title">Analiza tu CV</h1>
      <p className="note mt-1.5 mb-6">
        Compara tu currículum con una oferta, revisa las evidencias y decide qué mejorar.
      </p>
      <AtsWorkspace key={key ? JSON.stringify(key) : "manual"} offer={offer} offerNotice={offerNotice} cvOwner={(await currentUser())?.id} />
    </main>
  );
}
