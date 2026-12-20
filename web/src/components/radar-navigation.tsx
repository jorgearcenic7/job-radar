import Link from "next/link";
import type { ReactNode } from "react";
import { RadarLogo } from "@/components/radar-logo";

export function RadarNavigation({
  current,
  children,
}: {
  current: "radar" | "ats";
  children?: ReactNode;
}) {
  return (
    <nav aria-label="Navegación principal" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
      <Link href="/" className="inline-flex items-center gap-3 rounded-md text-sm font-semibold tracking-tight text-white">
        <RadarLogo />
        Job Radar
      </Link>
      <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1 text-xs font-semibold">
        <Link href="/" aria-current={current === "radar" ? "page" : undefined} className="radar-nav-link">
          Radar
        </Link>
        <Link href="/ats" aria-current={current === "ats" ? "page" : undefined} className="radar-nav-link">
          ATS
        </Link>
        <span aria-hidden="true" className="mx-1 h-4 w-px bg-white/15" />
        {/* POST sin JavaScript: un enlace GET podría cerrar la sesión desde otra web. */}
        <form action="/auth/logout" method="post">
          <button type="submit" className="radar-nav-link cursor-pointer">
            Salir
          </button>
        </form>
      </div>
      {children && <div className="basis-full sm:basis-auto">{children}</div>}
    </nav>
  );
}
