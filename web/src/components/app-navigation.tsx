"use client";

import { IntentLink } from "@/components/intent-link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { BoardIcon, DocumentIcon, PersonIcon, SearchIcon, TargetIcon } from "@/components/icons";

type Item = { href: string; label: string; icon: ReactNode; matches: (path: string) => boolean };

const OFFERS: Item = {
  href: "/",
  label: "Ofertas",
  icon: <SearchIcon />,
  matches: (path) => path === "/" || path === "/oferta",
};
const CV_CHECK: Item = {
  href: "/ats",
  label: "Tu CV",
  icon: <DocumentIcon />,
  matches: (path) => path === "/ats",
};
const PRIVATE: Item[] = [
  OFFERS,
  {
    href: "/panel",
    label: "Para ti",
    icon: <TargetIcon />,
    matches: (path) => path === "/panel" || path === "/panel/oferta",
  },
  {
    href: "/panel/candidaturas",
    label: "Candidaturas",
    icon: <BoardIcon />,
    matches: (path) => path.startsWith("/panel/candidaturas"),
  },
  CV_CHECK,
  {
    href: "/panel/perfil",
    label: "Perfil",
    icon: <PersonIcon />,
    matches: (path) => path.startsWith("/panel/perfil"),
  },
];

export type Access = "signed-in" | "signed-out" | "no-panel";

/**
 * Una sola navegación para toda la web. Con la sesión abierta, en el móvil pasa
 * a una barra inferior, al alcance del pulgar.
 */
export function AppNavigation({ access }: { access: Access }) {
  const path = usePathname();
  const signedIn = access === "signed-in";
  const items = signedIn ? PRIVATE : [OFFERS, CV_CHECK];
  const current = (item: Item) => (item.matches(path) ? "page" : undefined);

  return (
    <>
      <nav aria-label="Principal" className={`items-center gap-1 ${signedIn ? "hidden md:flex" : "flex"}`}>
        {items.map((item) => (
          <IntentLink key={item.href} href={item.href} aria-current={current(item)} className="app-nav-link">
            {item.label}
          </IntentLink>
        ))}
        {access === "signed-out" && (
          <IntentLink href="/panel" aria-current={path.startsWith("/panel") ? "page" : undefined} className="app-nav-link">
            Entrar
          </IntentLink>
        )}
      </nav>
      {signedIn && (
        <nav aria-label="Principal, móvil" className="app-tabs">
          {items.map((item) => (
            <IntentLink key={item.href} href={item.href} aria-current={current(item)} className="app-tab">
              {item.icon}
              {item.label}
            </IntentLink>
          ))}
        </nav>
      )}
    </>
  );
}
