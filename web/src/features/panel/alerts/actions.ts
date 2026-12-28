"use server";

import { revalidatePath } from "next/cache";

import { addApplication } from "../applications/repository";
import { requireUser } from "../auth/session";
import { hideOffer } from "../for-you/hidden-offers";
import { linkedinUrl } from "./alert-offer";
import { getAlert } from "./repository";

/** Guarda la oferta en Candidaturas o la oculta. En ambos casos sale de la lista. */
export async function decideAlert(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = form.get("id");
  const decision = form.get("decision");
  const offer = typeof id === "string" ? await getAlert(user.id, id) : null;
  if (typeof id !== "string" || !offer) return;

  if (decision === "save") await addApplication(user.id, { ...offer, url: linkedinUrl(id) }, "saved");
  else if (decision === "hide") await hideOffer(user.id, offer);
  revalidatePath("/panel", "layout");
}
