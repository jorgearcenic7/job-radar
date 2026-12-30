"use server";

import { revalidatePath } from "next/cache";

import { isStatus } from "../applications/application";
import { requireUser } from "../auth/session";
import { isUuid } from "../ids";
import { NEW_APPLICATION } from "./link";
import { connectMail, disconnectMail, resolveMail } from "./repository";

export async function startMailConnection(): Promise<string> {
  const user = await requireUser();
  return connectMail(user.id);
}

export async function stopMailConnection(): Promise<void> {
  const user = await requireUser();
  await disconnectMail(user.id);
  revalidatePath("/panel/perfil");
}

export async function decideMail(form: FormData): Promise<void> {
  const user = await requireUser();
  const messageId = form.get("messageId");
  if (typeof messageId !== "string") return;

  if (form.get("decision") === "ignore") {
    await resolveMail(user.id, messageId, null);
  } else {
    const applicationId = form.get("applicationId");
    const status = form.get("status");
    if (applicationId !== NEW_APPLICATION && !isUuid(applicationId)) return;
    if (!isStatus(status)) return;
    await resolveMail(user.id, messageId, { applicationId, status });
  }
  revalidatePath("/panel", "layout");
}
