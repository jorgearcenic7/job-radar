import type { ReactNode } from "react";

/** Cabecera de un apartado del perfil. */
export function SettingsHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div>
      <h2 className="heading">{title}</h2>
      {children && <p className="note mt-1">{children}</p>}
    </div>
  );
}

/** Un ajuste: qué es a la izquierda y cómo se cambia a la derecha. */
export function Setting({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="setting">
      <div>
        <p className="text-sm font-semibold">{title}</p>
        {hint && <p className="mt-1 text-[13px] leading-5 text-muted">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
