import type { RadarOfferKey } from "@/features/ats/presentation/radar-offer";

export function offerHref({ source, job }: RadarOfferKey): string {
  return `/oferta?${new URLSearchParams({ source, job })}`;
}
