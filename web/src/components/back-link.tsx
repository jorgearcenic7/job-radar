"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";

import { cameFromInside } from "@/components/intent-link";

/** Vuelve a la lista tal como estaba, con sus filtros; si se entró directo, a la portada. */
export function BackLink() {
  const router = useRouter();

  function goBack(event: MouseEvent) {
    if (!cameFromInside() || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    router.back();
  }

  return (
    <Link href="/" prefetch={false} onClick={goBack} className="btn-quiet -ml-1 px-1">
      ← Volver
    </Link>
  );
}
