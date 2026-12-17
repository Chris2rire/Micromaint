"use client";

import { useFormAction } from "@/lib/use-form-action";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Alert } from "@/components/ui/display";
import { changePasswordAction, type FormState } from "../parametres/actions";

export function PasswordForm() {
  const [state, action, pending] = useFormAction<FormState>(changePasswordAction, {});
  return (
    <form onSubmit={action} className="flex flex-col gap-4" noValidate>
      {state.ok && <Alert tone="success" title="Mot de passe changé" />}
      {state.error && <Alert tone="danger" title={state.error} />}
      <Field label="Mot de passe actuel" required>
        <Input name="current" type="password" autoComplete="current-password" />
      </Field>
      <Field label="Nouveau mot de passe" required help="8 caractères au minimum.">
        <Input name="next" type="password" autoComplete="new-password" />
      </Field>
      <Field label="Confirmer le nouveau mot de passe" required error={state.errors?.confirm}>
        <Input name="confirm" type="password" autoComplete="new-password" />
      </Field>
      <Button type="submit" loading={pending} className="self-start">Changer le mot de passe</Button>
    </form>
  );
}
