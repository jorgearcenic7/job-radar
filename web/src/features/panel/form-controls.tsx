"use client";

import type { ComponentProps, ReactNode } from "react";
import { useFormStatus } from "react-dom";

export function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & ComponentProps<"input">) {
  return (
    <label className="field">
      {label}
      <input className="input" {...input} />
      {hint && <span className="font-normal text-slate-500">{hint}</span>}
    </label>
  );
}

export function SubmitButton({
  children,
  pendingLabel = "Guardando…",
}: { children: ReactNode; pendingLabel?: string }) {
  const { pending } = useFormStatus();

  return (
    <button className="btn btn-primary" disabled={pending} aria-busy={pending}>
      {pending ? pendingLabel : children}
    </button>
  );
}

export function FormMessage({ ok, children }: { ok: boolean; children?: ReactNode }) {
  return (
    <p role={ok ? "status" : "alert"} className={`panel-message ${ok ? "" : "panel-message-error"}`}>
      {children}
    </p>
  );
}
