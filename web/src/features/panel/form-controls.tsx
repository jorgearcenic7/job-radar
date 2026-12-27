"use client";

import type { ComponentProps, ReactNode } from "react";
import { useFormStatus } from "react-dom";

export function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & ComponentProps<"input">) {
  return (
    <label className="panel-field">
      {label}
      <input className="panel-input" {...input} />
      {hint && <span className="font-normal text-slate-500">{hint}</span>}
    </label>
  );
}

export function SubmitButton({ children }: { children: ReactNode }) {
  const { pending } = useFormStatus();

  return (
    <button className="primary-button min-h-11" disabled={pending} aria-busy={pending}>
      {pending ? "Guardando…" : children}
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
