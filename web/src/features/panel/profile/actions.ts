"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "../auth/session";
import { isUuid } from "../ids";
import { parseProfile } from "./profile";
import { addAnswer, deleteAnswer, saveProfile } from "./repository";

export type FormState = { ok: boolean; message: string } | null;

export async function updateProfile(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const result = parseProfile(form);
  if (!result.ok) return { ok: false, message: result.error };

  await saveProfile(user.id, result.profile);
  revalidatePath("/panel", "layout");
  return { ok: true, message: "Perfil guardado." };
}

export async function createAnswer(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const question = String(form.get("question") ?? "").trim().slice(0, 200);
  const answer = String(form.get("answer") ?? "").trim().slice(0, 4000);
  if (!question || !answer) {
    return { ok: false, message: "Escribe la pregunta y tu respuesta." };
  }
  if (!(await addAnswer(user.id, { question, answer }))) {
    return { ok: false, message: "Has llegado al máximo de 50 respuestas." };
  }
  revalidatePath("/panel", "layout");
  return { ok: true, message: "Respuesta guardada." };
}

export async function removeAnswer(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = form.get("id");
  if (!isUuid(id)) return;
  await deleteAnswer(user.id, id);
  revalidatePath("/panel", "layout");
}
