"use server";

import { revalidatePath } from "next/cache";

import { readRadarOfferKey } from "@/features/ats/presentation/radar-offer";
import { getOffer } from "@/features/offers/repository";

import { findStatus, trackJob, untrackSaved } from "../applications/repository";
import { requireUser } from "../auth/session";
import { excludeTerm } from "../profile/repository";
import { hideOffer, restoreAllOffers, restoreOffer } from "./hidden-offers";
import { removeRating, saveRating } from "./ratings";

const isName = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 500;
const isPercentage = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 100;

export type Verdict = "interested" | "dismissed" | null;

/**
 * Guarda la oferta en Candidaturas o la oculta, y anota la decisión para medir
 * los aciertos. Con `null` deshace la decisión anterior.
 */
export async function rateOffer(
  offer: { source: string; job: string; fit: number | null },
  verdict: Verdict,
): Promise<void> {
  const user = await requireUser();
  const key = readRadarOfferKey({ source: String(offer.source), job: String(offer.job) });
  // Empresa y título salen de la base de datos, no del navegador.
  const found = key && (await getOffer(key));
  if (!key || !found) throw new Error("offer-not-found");

  if (verdict === null) {
    await restoreOffer(user.id, found);
    await untrackSaved(user.id, key);
    await removeRating(user.id, found);
  } else {
    if (verdict === "dismissed") await hideOffer(user.id, found);
    // Desde otra pestaña pudo marcarse ya como presentada: no se retrocede.
    else if ((await findStatus(user.id, key.source, key.job)) === null)
      await trackJob(user.id, { ...found, ...key }, "saved");
    await saveRating(user.id, found, {
      interested: verdict === "interested",
      fit: isPercentage(offer.fit) ? offer.fit : null,
    });
  }
  revalidatePath("/panel", "layout");
}

/** Añade la empresa a lo que no se quiere ver; se puede quitar en Perfil. */
export async function excludeCompany(company: string): Promise<void> {
  const user = await requireUser();
  if (!isName(company)) return;
  // El perfil separa por comas: «Ejemplo, Inc.» descartaría todo lo que lleve «Inc».
  const [term] = company.split(/[,;\n]/);
  if (term.trim()) await excludeTerm(user.id, term.trim().slice(0, 80));
  revalidatePath("/panel", "layout");
}

export async function showHiddenOffers(): Promise<void> {
  const user = await requireUser();
  await restoreAllOffers(user.id);
  revalidatePath("/panel");
}
