export type RadarOfferKey = { source: string; job: string };

export type RadarOffer = {
  title: string;
  company: string;
  description: string | null;
};

/** La URL solo lleva la identidad pública de la oferta, nunca datos del CV. */
export function radarOfferHref(source: string, job: string): string {
  return `/ats?${new URLSearchParams({ source, job })}`;
}

export function readRadarOfferKey(
  params: Record<string, string | string[] | undefined>,
): RadarOfferKey | null {
  const { source, job } = params;
  if (
    typeof source !== "string" || !source.trim() || source.length > 256 ||
    typeof job !== "string" || !job.trim() || job.length > 1024
  ) return null;
  return { source, job };
}
