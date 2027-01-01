"use client";

import { useRouter } from "next/navigation";
import { useActionState, useRef } from "react";

import { removeAllCvs } from "../cv/cv-store";
import { Field, FormMessage, SubmitButton } from "../form-controls";
import { Setting, SettingsHeader } from "../setting";
import type { FormState } from "../profile/actions";
import { changePassword, deleteAccount } from "./actions";

export function AccountSection({ userId, username }: { userId: string; username: string }) {
  const [state, action] = useActionState(changePassword, null);

  return (
    <section className="card">
      <SettingsHeader title="Cuenta">Has entrado como {username}.</SettingsHeader>
      <Setting title="Contraseña" hint="Al menos 12 caracteres.">
      <form action={action} className="grid gap-4">
        {/* El gestor de contraseñas necesita saber de qué usuario es. */}
        <input type="text" name="username" autoComplete="username" value={username} readOnly hidden />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Contraseña actual" name="password" type="password" autoComplete="current-password" required />
          <Field label="Contraseña nueva" name="newPassword" type="password" autoComplete="new-password" minLength={12} required />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <SubmitButton>Cambiar contraseña</SubmitButton>
          {state && <FormMessage ok={state.ok}>{state.message}</FormMessage>}
        </div>
      </form>
      </Setting>
      <Setting title="Tus datos" hint="Todo lo que guarda tu cuenta, en un archivo.">
        <a href="/panel/datos" download className="btn">Descargar mis datos</a>
      </Setting>
      <Setting title="Borrar la cuenta" hint="No se puede deshacer.">
        <DeleteAccount userId={userId} />
      </Setting>
    </section>
  );
}

function DeleteAccount({ userId }: { userId: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action] = useActionState(async (previous: FormState, form: FormData) => {
    const result = await deleteAccount(previous, form);
    if (result?.ok) {
      // El CV solo está aquí: el servidor no puede borrarlo.
      await removeAllCvs(userId).catch(() => undefined);
      router.replace("/");
    }
    return result;
  }, null);

  return (
    <>
      <button type="button" className="btn btn-danger" onClick={() => dialog.current?.showModal()}>
        Borrar mi cuenta
      </button>
      <dialog ref={dialog} aria-labelledby="delete-account" className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl p-6 backdrop:bg-slate-950/50">
        <h2 id="delete-account" className="heading">Borrar tu cuenta</h2>
        <p className="note mt-2">
          Se borran tu perfil, tus respuestas, tus candidaturas y los CV de este navegador. No se
          puede deshacer. Si conectaste Gmail, borra también el proyecto de Apps Script.
        </p>
        <form action={action} className="mt-5 grid gap-4">
          <Field label="Tu contraseña" name="password" type="password" autoComplete="current-password" required />
          {state && !state.ok && <FormMessage ok={false}>{state.message}</FormMessage>}
          <div className="flex items-center gap-4">
            <SubmitButton pendingLabel="Borrando…">Borrar para siempre</SubmitButton>
            <button type="button" className="btn-quiet" onClick={() => dialog.current?.close()}>Cancelar</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
