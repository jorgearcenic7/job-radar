"use client";

import { useActionState } from "react";

import { Field, FormMessage, SubmitButton } from "../form-controls";
import { signIn, signUp } from "./actions";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const isSignUp = mode === "sign-up";
  const [state, action] = useActionState(isSignUp ? signUp : signIn, null);

  return (
    <form action={action} className="grid gap-5">
      {isSignUp && (
        <Field label="Código de alta" name="code" type="password" autoComplete="off" required />
      )}
      <Field label="Usuario" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
      <Field
        label="Contraseña"
        name="password"
        type="password"
        autoComplete={isSignUp ? "new-password" : "current-password"}
        minLength={isSignUp ? 12 : undefined}
        hint={isSignUp ? "Al menos 12 caracteres. Mejor si la crea tu gestor de contraseñas." : undefined}
        required
      />
      {state && <FormMessage ok={false}>{state.error}</FormMessage>}
      <SubmitButton>{isSignUp ? "Crear cuenta" : "Entrar"}</SubmitButton>
    </form>
  );
}
