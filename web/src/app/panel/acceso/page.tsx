import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthForm } from "@/features/panel/auth/auth-form";
import { returnPath } from "@/features/panel/auth/return-path";
import { currentUser } from "@/features/panel/auth/session";

export default async function SignInPage({ searchParams }: PageProps<"/panel/acceso">) {
  const returnTo = returnPath((await searchParams).volver);
  if (await currentUser()) redirect(returnTo);

  return (
    <main className="page max-w-md">
      <h1 className="page-title">Entra en tu panel</h1>
      <p className="note mt-2 mb-6">
        Es una zona privada con cuentas creadas por invitación.
      </p>
      <div className="card">
        <AuthForm mode="sign-in" returnTo={returnTo} />
      </div>
      {process.env.PANEL_SETUP_CODE && (
        <p className="note mt-5">
          ¿Tienes un código?{" "}
          <Link href="/panel/alta" className="link">
            Crea tu cuenta
          </Link>
        </p>
      )}
    </main>
  );
}
