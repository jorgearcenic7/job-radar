import type { Metadata } from "next";
import { Suspense } from "react";
import { RadarLoading } from "@/components/radar-loading";
import { RadarNavigation } from "@/components/radar-navigation";
import { AtsWorkspace } from "@/features/ats/presentation/ats-workspace";
import { readRadarOfferKey, type RadarOffer } from "@/features/ats/presentation/radar-offer";
import { requireOwner } from "@/lib/auth/owner";
import { getRadarOfferForAts } from "@/lib/jobs";

export const metadata: Metadata = {
  title: "JobRadar ATS · Analiza tu CV",
  description: "Compara tu CV con una oferta y revisa sus requisitos de forma local.",
};

export const dynamic = "force-dynamic";

export default async function AtsPage(props: PageProps<"/ats">) {
  await requireOwner();
  return (
    <Suspense fallback={<RadarLoading />}>
      <AtsContent {...props} />
    </Suspense>
  );
}

async function AtsContent({ searchParams }: PageProps<"/ats">) {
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
    <main className="min-h-screen">
      <div className="hero">
        <div className="relative z-10 mx-auto max-w-6xl px-5 pt-7 pb-16 sm:px-8 sm:pt-9 sm:pb-20">
          <RadarNavigation current="ats" />
          <header className="mt-9 max-w-2xl sm:mt-12">
            <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-emerald-300 uppercase">JobRadar ATS</p>
            <h1 className="text-4xl leading-[1.08] font-semibold tracking-[-0.045em] text-white sm:text-5xl">
              Analiza tu CV
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300 sm:text-base">
              Compara tu currículum con una oferta, revisa las evidencias y decide qué mejorar.
            </p>
          </header>
        </div>
      </div>
      <div className="relative z-10 mx-auto -mt-7 max-w-6xl px-5 pb-16 sm:-mt-8 sm:px-8">
        <AtsWorkspace key={key ? JSON.stringify(key) : "manual"} offer={offer} offerNotice={offerNotice} />
      </div>
    </main>
  );
}
