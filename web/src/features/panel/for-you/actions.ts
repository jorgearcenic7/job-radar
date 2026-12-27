"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "../auth/session";
import { hideOffer, restoreAllOffers, restoreOffer, type OfferName } from "./hidden-offers";

const isName = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 500;

/** No revalida la página: la lista ya la quita y así no se reordena al leerla. */
export async function setOfferHidden(
  { company, title }: OfferName,
  hidden: boolean,
): Promise<void> {
  const user = await requireUser();
  if (!isName(company) || !isName(title)) return;
  await (hidden ? hideOffer : restoreOffer)(user.id, { company, title });
}

export async function showHiddenOffers(): Promise<void> {
  const user = await requireUser();
  await restoreAllOffers(user.id);
  revalidatePath("/panel");
}
