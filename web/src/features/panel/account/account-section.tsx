"use client";

import { useRouter } from "next/navigation";
import { useActionState, useRef } from "react";

import { removeCv } from "../cv/cv-store";
import { Field, FormMessage, SubmitButton } from "../form-controls";
import type { FormState } from "../profile/actions";
import { changePassword, deleteAccount } from "./actions";

export function AccountSection({ userId, username }: { userId: string; username: string }) {
  const [state, action] = useActionState(changePassword, null);

  return (
    <section className="card grid gap-6" aria-labelledby="account-heading">
      <h2 id="account-heading" className="heading">Tu cuenta</h2>

      <form action={action} className="grid gap-4">
        {/* El gestor de contraseñas necesita saber de qué usuario es. */}
        <input type="text" name="username" autoComplete="username" value={username} readOnly hidden />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Contraseña actual" name="password" type="password" autoComplete="current-password" required />
          <Field label="Contraseña nueva" name="newPassword" type="password" autoComplete="new-password" minLength={12} hint="Al menos 12 caracteres." required />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <SubmitButton>Cambiar contraseña</SubmitButton>
          {state && <FormMessage ok={state.ok}>{state.message}</FormMessage>}
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-slate-200 pt-5">
        <a href="/panel/datos" download className="btn">Descargar mis datos</a>
        <DeleteAccount userId={userId} />
      </div>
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
      await removeCv(userId).catch(() => undefined);
      router.replace("/");
    }
    return result;
  }, null);

  return (
    <>
      <button type="button" className="btn-quiet" onClick={() => dialog.current?.showModal()}>
        Borrar mi cuenta
      </button>
      <dialog ref={dialog} aria-labelledby="delete-account" className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl p-6 backdrop:bg-slate-950/50">
        <h2 id="delete-account" className="heading">Borrar tu cuenta</h2>
        <p className="note mt-2">
          Se borran tu perfil, tus respuestas, tus candidaturas y el CV de este navegador. No se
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
