"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

let navigated = false;

/** Se ha llegado a esta página desde otra de Job Radar, sin recargar. */
export const cameFromInside = () => navigated;

/**
 * Pide la página al apuntar o tocar, no al mostrarse: con veinte ofertas por
 * pantalla, la precarga automática consultaría la base para todas.
 */
export function IntentLink(props: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const [intended, setIntended] = useState(false);
  const intend = () => setIntended(true);

  return (
    <Link
      {...props}
      prefetch={intended}
      onNavigate={() => { navigated = true; }}
      onPointerEnter={intend}
      onTouchStart={intend}
      onFocus={intend}
    />
  );
}
