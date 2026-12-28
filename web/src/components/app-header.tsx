import Link from "next/link";

import { AppNavigation } from "@/components/app-navigation";
import { RadarLogo } from "@/components/radar-logo";
import { signOut } from "@/features/panel/auth/actions";
import { currentUser, type PanelUser } from "@/features/panel/auth/session";
import { isPanelConfigured } from "@/features/panel/db";

/** Si la base del panel falla, la parte pública sigue funcionando. */
async function visitor(): Promise<PanelUser | null> {
  try {
    return await currentUser();
  } catch (error) {
    console.error("panel_session_unavailable", error instanceof Error ? error.name : "unknown");
    return null;
  }
}

export async function AppHeader() {
  const user = await visitor();

  return (
    <header className="app-header">
      <div className="mx-auto flex min-h-[60px] max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" className="inline-flex items-center gap-2.5 text-[15px] font-semibold tracking-tight">
          <RadarLogo />
          Job Radar
        </Link>
        <AppNavigation access={user ? "signed-in" : isPanelConfigured ? "signed-out" : "no-panel"} />
        {user && (
          <form action={signOut} className="flex items-center gap-1 text-sm text-slate-300">
            <span className="max-w-32 truncate">{user.username}</span>
            <button className="app-nav-link">Salir</button>
          </form>
        )}
      </div>
    </header>
  );
}
