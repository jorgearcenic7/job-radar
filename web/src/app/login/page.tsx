import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RadarLogo } from "@/components/radar-logo";
import { readAuthConfig } from "@/lib/auth/config";
import { safeReturnTo } from "@/lib/auth/github";
import { currentOwner } from "@/lib/auth/owner";

export const metadata: Metadata = {
  title: "Entrar · Job Radar",
  robots: { index: false, follow: false },
};

const errorMessages = {
  config: "El acceso no está configurado en este despliegue. Revisa las variables de entorno.",
  denied: "Has cancelado la autorización en GitHub.",
  state: "La solicitud de acceso ha caducado. Vuelve a intentarlo.",
  exchange: "GitHub no ha completado el acceso. Vuelve a intentarlo.",
  profile: "No se ha podido leer tu cuenta de GitHub. Vuelve a intentarlo.",
  forbidden: "Esta cuenta de GitHub no tiene acceso a Job Radar.",
  session: "No se ha podido iniciar la sesión. Vuelve a intentarlo.",
};

function GithubMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="18" height="18" fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeReturnTo(params.next);
  if (await currentOwner()) redirect(next);

  const configured = readAuthConfig() !== null;
  const error = typeof params.error === "string" && Object.hasOwn(errorMessages, params.error)
    ? errorMessages[params.error as keyof typeof errorMessages] : undefined;
  const notice = !configured ? errorMessages.config : error;
  const href = next === "/" ? "/auth/github" : `/auth/github?${new URLSearchParams({ next })}`;

  return (
    <main className="hero flex min-h-screen items-center justify-center px-5 py-12">
      <section
        aria-labelledby="login-title"
        className="relative z-10 w-full max-w-sm rounded-[18px] border border-white/10 bg-white p-7 shadow-2xl sm:p-8"
      >
        <div className="flex items-center gap-3">
          <RadarLogo />
          <span className="text-sm font-semibold tracking-tight text-slate-900">Job Radar</span>
        </div>
        <h1 id="login-title" className="mt-8 text-2xl font-semibold tracking-[-0.03em] text-slate-950">
          Acceso privado
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Entra con la cuenta de GitHub autorizada para ver el radar y analizar tu CV.
        </p>

        {params.logged_out === "1" && !notice && (
          <p role="status" className="mt-5 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            Has cerrado la sesión.
          </p>
        )}
        {notice && (
          <p role="alert" className="mt-5 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {notice}
          </p>
        )}

        {configured ? (
          <a href={href} className="primary-button mt-7 flex w-full items-center justify-center gap-2">
            <GithubMark />
            Entrar con GitHub
          </a>
        ) : (
          <button type="button" disabled className="primary-button mt-7 flex w-full cursor-not-allowed items-center justify-center gap-2 opacity-50">
            <GithubMark />
            Entrar con GitHub
          </button>
        )}
      </section>
    </main>
  );
}
