import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthForm } from "@/features/panel/auth/auth-form";
import { currentUser } from "@/features/panel/auth/session";

export default async function SignInPage() {
  if (await currentUser()) redirect("/panel");

  return (
    <main className="mx-auto max-w-sm pt-12">
      <h1 className="text-2xl font-semibold tracking-tight">Entra en tu panel</h1>
      <p className="panel-note mt-2 mb-6">
        Es una zona privada con cuentas creadas por invitación.
      </p>
      <div className="panel-card">
        <AuthForm mode="sign-in" />
      </div>
      {process.env.PANEL_SETUP_CODE && (
        <p className="panel-note mt-5">
          ¿Tienes un código?{" "}
          <Link href="/panel/alta" className="font-semibold text-emerald-800 underline underline-offset-2">
            Crea tu cuenta
          </Link>
        </p>
      )}
    </main>
  );
}
