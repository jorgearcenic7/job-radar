import Link from "next/link";
import { connection } from "next/server";

import { AppNavigation } from "@/components/app-navigation";
import { RadarLogo } from "@/components/radar-logo";
import { signOut } from "@/features/panel/auth/actions";
import { visitor } from "@/features/panel/auth/session";
import { isPanelConfigured } from "@/features/panel/db";

export async function AppHeader() {
  // La CSP lleva un nonce por petición: ninguna página puede generarse al
  // compilar, tampoco cuando aún no hay panel ni sesión que leer.
  await connection();
  const user = await visitor();

  return (
    <header className="app-header">
      <div className="mx-auto flex min-h-[60px] max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link href={user ? "/panel" : "/"} className="inline-flex items-center gap-2.5 text-[15px] font-semibold tracking-tight">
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
