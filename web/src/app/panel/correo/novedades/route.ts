import type { NextRequest } from "next/server";

import { panelOfferHref } from "@/features/panel/apply/application-form";
import { isPanelConfigured } from "@/features/panel/db";
import { getSeen, withoutSeen } from "@/features/panel/for-you/hidden-offers";
import { matchesTargets } from "@/features/panel/for-you/ranking";
import { getCandidates } from "@/features/panel/for-you/repository";
import { digestWindow, renderDigest } from "@/features/panel/mail/offers-digest";
import { bearerToken, userOfToken } from "@/features/panel/mail/repository";
import { canSearch } from "@/features/panel/profile/profile";
import { getProfile } from "@/features/panel/profile/repository";

/**
 * Ofertas nuevas del perfil para que el script de Gmail las envíe a su dueño.
 * El script guarda hasta cuándo ha avisado, así un envío fallido se repite.
 */
export async function GET(request: NextRequest): Promise<Response> {
  if (!isPanelConfigured) return new Response(null, { status: 404 });

  const token = bearerToken(request);
  const userId = token && (await userOfToken(token));
  if (!userId) return new Response(null, { status: 401 });

  const period = digestWindow(request.nextUrl.searchParams.get("desde"), new Date());
  if (!period) return new Response(null, { status: 400 });

  const profile = await getProfile(userId);
  const targets = { titles: profile.targetTitles, families: profile.targetFamilies };
  const found = canSearch(profile)
    ? withoutSeen(await getCandidates(profile, period), await getSeen(userId))
    : [];
  const { origin } = request.nextUrl;
  const offers = found
    .filter((candidate) => matchesTargets(candidate, targets))
    .map(({ source, job, ...offer }) => ({ ...offer, url: origin + panelOfferHref(source, job) }));

  return Response.json(
    { hasta: period.until.toISOString(), correo: renderDigest(offers, `${origin}/panel`) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
