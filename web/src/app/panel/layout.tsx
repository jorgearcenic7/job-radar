import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { RadarNavigation } from "@/components/radar-navigation";
import { signOut } from "@/features/panel/auth/actions";
import { currentUser } from "@/features/panel/auth/session";
import { isPanelConfigured } from "@/features/panel/db";
import { PanelTabs } from "@/features/panel/panel-tabs";

import "./panel.css";

export const metadata: Metadata = {
  title: "Mi panel · Job Radar",
  robots: { index: false, follow: false },
};

export default async function PanelLayout({ children }: LayoutProps<"/panel">) {
  if (!isPanelConfigured) notFound();
  // Solo decide qué se pinta: cada página exige la sesión por su cuenta.
  const user = await currentUser();

  return (
    <div className="min-h-screen">
      <div className="hero">
        <div className="relative z-10 mx-auto max-w-6xl px-5 py-6 sm:px-8">
          <RadarNavigation current="panel">
            {user && (
              <form action={signOut} className="flex items-center gap-3 text-xs text-slate-300">
                <span>{user.username}</span>
                <button className="cursor-pointer rounded-md px-1 py-2 font-semibold text-white hover:underline">
                  Salir
                </button>
              </form>
            )}
          </RadarNavigation>
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
        {user && <PanelTabs />}
        {children}
      </div>
    </div>
  );
}
