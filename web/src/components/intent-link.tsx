"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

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
      onPointerEnter={intend}
      onTouchStart={intend}
      onFocus={intend}
    />
  );
}
