"use client";

import { useActionState, useRef } from "react";

import { Field, FormMessage, SubmitButton } from "../form-controls";
import type { FormState } from "../profile/actions";
import { createApplication } from "./actions";
import { ACTIVE_STATUSES, STATUSES } from "./application";

export function NewApplicationForm() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action] = useActionState(async (previous: FormState, form: FormData) => {
    const result = await createApplication(previous, form);
    if (result?.ok) dialog.current?.close();
    return result;
  }, null);

  return (
    <>
      <button type="button" className="ats-quiet-button" onClick={() => dialog.current?.showModal()}>
        Añadir otra
      </button>
      <dialog ref={dialog} aria-labelledby="new-application" className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl p-6 backdrop:bg-slate-950/50">
        <h2 id="new-application" className="panel-heading">Añadir candidatura</h2>
        <form action={action} className="mt-5 grid gap-4">
          <Field label="Empresa" name="company" maxLength={120} required />
          <Field label="Puesto" name="title" maxLength={200} required />
          <Field label="Enlace (opcional)" name="url" type="url" />
          <label className="panel-field">
            Estado
            <select name="status" defaultValue="applied" className="panel-input">
              {ACTIVE_STATUSES.map((status) => <option key={status} value={status}>{STATUSES[status]}</option>)}
            </select>
          </label>
          {state && !state.ok && <FormMessage ok={false}>{state.message}</FormMessage>}
          <div className="flex items-center gap-4">
            <SubmitButton>Añadir</SubmitButton>
            <button type="button" className="panel-quiet" onClick={() => dialog.current?.close()}>Cancelar</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
