"use client";

import type { ReactNode } from "react";

import { ChevronIcon } from "@/components/icons";

/** Apartado que se rellena una vez y después casi no se toca: se abre al pulsarlo. */
export function Fold({ title, status, children }: { title: string; status?: string; children: ReactNode }) {
  return (
    // Un campo no válido dentro de un apartado cerrado bloquearía el formulario sin explicarlo.
    <details className="card fold" onInvalidCapture={(event) => { event.currentTarget.open = true; }}>
      <summary>
        <h2 className="heading flex-1">{title}</h2>
        {status && <span className="text-sm text-muted">{status}</span>}
        <ChevronIcon />
      </summary>
      <div className="mt-4 grid gap-5">{children}</div>
    </details>
  );
}
