"use client";

import { useFormAction } from "@/lib/use-form-action";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Alert } from "@/components/ui/display";
import { loginAction, type LoginState } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useFormAction<LoginState>(loginAction, {});
  return (
    <form onSubmit={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error && <Alert tone="danger" title={state.error} />}
      <Field label="Identifiant" required>
        <Input name="login" autoComplete="username" autoCapitalize="none" defaultValue={state.login} autoFocus size="lg" />
      </Field>
      <Field label="Mot de passe" required>
        <Input name="password" type="password" autoComplete="current-password" size="lg" />
      </Field>
      <Button type="submit" size="lg" loading={pending} className="w-full">
        Se connecter
      </Button>
    </form>
  );
}
