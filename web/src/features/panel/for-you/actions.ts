"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "../auth/session";
import { excludeTerm } from "../profile/repository";
import { hideOffer, restoreAllOffers, restoreOffer } from "./hidden-offers";
import type { OfferName } from "./ranking";

const isName = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 500;

export async function setOfferHidden(
  { company, title }: OfferName,
  hidden: boolean,
): Promise<void> {
  const user = await requireUser();
  if (!isName(company) || !isName(title)) return;
  await (hidden ? hideOffer : restoreOffer)(user.id, { company, title });
  revalidatePath("/panel");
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
