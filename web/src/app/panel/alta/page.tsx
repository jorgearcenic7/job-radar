import { notFound, redirect } from "next/navigation";

import { AuthForm } from "@/features/panel/auth/auth-form";
import { currentUser } from "@/features/panel/auth/session";

export default async function SignUpPage() {
  if (!process.env.PANEL_SETUP_CODE) notFound();
  if (await currentUser()) redirect("/panel");

  return (
    <main className="mx-auto max-w-sm pt-12">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Crea tu cuenta</h1>
      <div className="panel-card">
        <AuthForm mode="sign-up" />
      </div>
    </main>
  );
}
