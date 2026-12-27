"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/panel", label: "Para ti" },
  { href: "/panel/candidaturas", label: "Candidaturas" },
  { href: "/panel/perfil", label: "Perfil" },
] as const;

export function PanelTabs() {
  const pathname = usePathname();

  return (
    <nav aria-label="Secciones del panel" className="mb-7 flex gap-6 overflow-x-auto border-b border-slate-200 pt-3">
      {TABS.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className="panel-tab">
          {label}
        </Link>
      ))}
    </nav>
  );
}
