"use server";

import { revalidatePath } from "next/cache";

import { readRadarOfferKey } from "@/features/ats/presentation/radar-offer";
import { getOffer } from "@/features/offers/repository";
import { safeExternalUrl } from "@/lib/urls";

import { requireUser } from "../auth/session";
import { isUuid } from "../ids";
import type { FormState } from "../profile/actions";
import { addDays, forgotten, isDay, localDay } from "./agenda";
import { isStatus, parseNewApplication, STATUSES } from "./application";
import {
  addApplication,
  changeStatus,
  clearNextStep,
  deleteApplication,
  getApplications,
  markSilent,
  postpone,
  saveNotes,
  trackJob,
} from "./repository";

const SNOOZE_DAYS = 7;
const refresh = () => revalidatePath("/panel", "layout");
const text = (form: FormData, name: string, limit: number) =>
  String(form.get(name) ?? "").trim().slice(0, limit);

/** Desde la ficha de una oferta: guardarla o marcarla como presentada. */
export async function trackOffer(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const key = readRadarOfferKey({
    source: String(form.get("source") ?? ""),
    job: String(form.get("job") ?? ""),
  });
  const status = form.get("status");
  if (!key || !isStatus(status)) return { ok: false, message: "Faltan datos de la oferta." };

  // Empresa, título y enlace salen de la base de datos, no del formulario.
  const offer = await getOffer(key);
  if (!offer) return { ok: false, message: "La oferta ya no está en el radar." };

  await trackJob(user.id, { ...offer, ...key }, status);
  refresh();
  return { ok: true, message: `Marcada como «${STATUSES[status]}».` };
}

export async function createApplication(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const application = parseNewApplication(form, safeExternalUrl);
  const status = form.get("status");
  if ("error" in application) return { ok: false, message: application.error };
  if (!isStatus(status)) return { ok: false, message: "Elige un estado." };

  await addApplication(user.id, application, status);
  refresh();
  return { ok: true, message: "Candidatura añadida." };
}

export async function updateStatus(id: string, status: string): Promise<void> {
  const user = await requireUser();
  if (!isUuid(id) || !isStatus(status)) return;
  await changeStatus(user.id, id, status);
  refresh();
}

export async function updateNotes(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = form.get("id");
  if (!isUuid(id)) return { ok: false, message: "No se encuentra la candidatura." };
  const nextStepOn = form.get("nextStepOn");
  await saveNotes(user.id, id, {
    nextStep: text(form, "nextStep", 200),
    nextStepOn: isDay(nextStepOn) ? nextStepOn : null,
    notes: text(form, "notes", 4_000),
  });
  refresh();
  return { ok: true, message: "Guardado." };
}

export async function postponeReminder(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = form.get("id");
  if (!isUuid(id)) return;
  await postpone(user.id, id, addDays(localDay(new Date()), SNOOZE_DAYS));
  refresh();
}

/** Se recalcula aquí: puede haber llegado una respuesta desde que se abrió la página. */
export async function closeForgotten(): Promise<void> {
  const user = await requireUser();
  const applications = forgotten(await getApplications(user.id), localDay(new Date()));
  if (applications.length === 0) return;
  await markSilent(user.id, applications.map(({ id }) => id));
  refresh();
}

export async function finishStep(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = form.get("id");
  if (!isUuid(id)) return;
  await clearNextStep(user.id, id);
  refresh();
}

export async function removeApplication(id: string): Promise<void> {
  const user = await requireUser();
  if (!isUuid(id)) return;
  await deleteApplication(user.id, id);
  refresh();
}
