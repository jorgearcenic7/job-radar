import { notFound, redirect } from "next/navigation";

import { AuthForm } from "@/features/panel/auth/auth-form";
import { currentUser } from "@/features/panel/auth/session";

export default async function SignUpPage() {
  if (!process.env.PANEL_SETUP_CODE) notFound();
  if (await currentUser()) redirect("/panel");

  return (
    <main className="page max-w-md">
      <h1 className="mb-6 page-title">Crea tu cuenta</h1>
      <div className="card">
        <AuthForm mode="sign-up" />
      </div>
    </main>
  );
}
