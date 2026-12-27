import Link from "next/link";
import type { ReactNode } from "react";
import { RadarLogo } from "@/components/radar-logo";
import { isPanelConfigured } from "@/features/panel/db";

export function RadarNavigation({
  current,
  children,
}: {
  current: "radar" | "ats" | "panel";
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
        {isPanelConfigured && (
          <Link href="/panel" prefetch={false} aria-current={current === "panel" ? "page" : undefined} className="radar-nav-link">
            Mi panel
          </Link>
        )}
      </div>
      {children && <div className="basis-full sm:basis-auto">{children}</div>}
    </nav>
  );
}
