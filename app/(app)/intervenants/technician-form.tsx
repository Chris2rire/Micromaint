"use client";

import Link from "next/link";
import { useFormAction } from "@/lib/use-form-action";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, Card } from "@/components/ui/display";
import { Field, Input, NativeSelect } from "@/components/ui/field";
import { saveTechnicianAction, type FormState } from "./actions";

export type TechnicianFormValues = {
  fullName: string; team: string; siteId: string; capacityHours: string; hourlyCost: string; active: boolean; hasAccount: boolean;
};

export function TechnicianForm({
  id,
  initial,
  sites,
}: {
  id: string | null;
  initial: TechnicianFormValues;
  sites: { id: string; name: string }[];
}) {
  const [state, onSubmit, pending] = useFormAction<FormState>((s, f) => saveTechnicianAction(id, s, f), {});
  const v = state.values ?? {};
  const e = state.errors ?? {};
  const val = (k: keyof TechnicianFormValues) => (k in v ? v[k] : String(initial[k] ?? ""));

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-2xl flex-col gap-5">
      {state.error && <Alert tone="danger" title="Enregistrement impossible">{state.error}</Alert>}
      <Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nom et prénom" required error={e.fullName} className="sm:col-span-2"
            help={initial.hasAccount ? "Ce nom s'affiche sur les bons de travail et le planning." : undefined}>
            <Input name="fullName" defaultValue={val("fullName")} maxLength={120} autoComplete="off" />
          </Field>
          <Field label="Site" required error={e.siteId}>
            <NativeSelect name="siteId" defaultValue={val("siteId")} placeholder="Choisir…" options={sites.map((s) => ({ value: s.id, label: s.name }))} />
          </Field>
          <Field label="Équipe" error={e.team} help="Par exemple : Équipe jour, Électriciens.">
            <Input name="team" defaultValue={val("team")} maxLength={60} />
          </Field>
          <Field label="Capacité par jour" required error={e.capacityHours} help="Heures de travail planifiables sur une journée.">
            <Input name="capacityHours" inputMode="decimal" defaultValue={val("capacityHours")} suffix="h" />
          </Field>
          <Field label="Coût horaire" error={e.hourlyCost} help="Sert au calcul du coût de main-d'œuvre des BT.">
            <Input name="hourlyCost" inputMode="decimal" defaultValue={val("hourlyCost")} suffix="€" />
          </Field>
          {id && (
            <div className="sm:col-span-2">
              <Checkbox name="active" defaultChecked={"active" in v ? v.active === "on" : initial.active} label="Intervenant actif (apparaît dans le planning)" />
            </div>
          )}
        </div>
      </Card>
      <div className="flex justify-end gap-2">
        <Button asChild variant="secondary">
          <Link href={id ? `/intervenants/${id}` : "/intervenants"}>Annuler</Link>
        </Button>
        <Button type="submit" aria-busy={pending || undefined} disabled={pending}>
          {pending ? "Enregistrement…" : id ? "Enregistrer" : "Créer l'intervenant"}
        </Button>
      </div>
    </form>
  );
}
