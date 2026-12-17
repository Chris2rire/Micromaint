"use client";

import Link from "next/link";
import { useFormAction } from "@/lib/use-form-action";
import { ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/display";
import { EquipmentPicker, type PickerEquipment } from "@/components/equipment-picker";
import { cn } from "@/lib/cn";
import { createRequestAction, type FormState } from "../actions";

const urgencies = [
  { v: "1", label: "Urgent", hint: "Arrêt de production ou danger", cls: "peer-checked:border-danger peer-checked:bg-danger-soft" },
  { v: "2", label: "Rapide", hint: "Production dégradée", cls: "peer-checked:border-warning peer-checked:bg-warning-soft" },
  { v: "3", label: "Normal", hint: "À traiter dans la semaine", cls: "peer-checked:border-accent peer-checked:bg-accent-soft" },
  { v: "4", label: "Quand possible", hint: "Pas de gêne immédiate", cls: "peer-checked:border-neutral peer-checked:bg-neutral-soft" },
];

export function RequestForm({ equipment, defaultEquipment }: { equipment: PickerEquipment[]; defaultEquipment?: string }) {
  const [state, action, pending] = useFormAction<FormState>(createRequestAction, {});
  const v = state.values ?? { equipmentId: defaultEquipment ?? "", urgency: "3" };
  const e = state.errors ?? {};
  return (
    <form onSubmit={action} className="flex max-w-[var(--mm-layout-form-max)] flex-col gap-5" noValidate>
      {Object.keys(e).length > 0 && <Alert tone="danger" title="Vérifiez les champs signalés" />}
      <Card>
        <div className="flex flex-col gap-5">
          <Field label="Équipement concerné" required error={e.equipmentId}>
            <EquipmentPicker name="equipmentId" items={equipment} defaultValue={v.equipmentId} size="lg" />
          </Field>

          <Field label="Que constatez-vous ?" required help="Bruit, fuite, arrêt, message d'erreur… Plus c'est précis, plus l'intervention sera rapide." error={e.description}>
            <Textarea name="description" defaultValue={v.description} rows={4} maxLength={4000} className="text-md" />
          </Field>

          <fieldset>
            <legend className="mb-2 text-base font-medium">
              Urgence<span aria-hidden className="ml-0.5 text-danger">*</span>
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {urgencies.map((u) => (
                <label key={u.v} className="relative cursor-pointer">
                  <input type="radio" name="urgency" value={u.v} defaultChecked={v.urgency === u.v} className="peer sr-only" />
                  <span
                    className={cn(
                      "flex h-full flex-col gap-0.5 rounded-md border border-border-strong bg-bg p-3 hover:border-muted",
                      "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus",
                      u.cls,
                    )}
                  >
                    <span className="font-semibold">{u.label}</span>
                    <span className="text-sm text-muted">{u.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <p className="mb-2 text-base font-medium">Photo</p>
            <Button variant="secondary" disabled title="Disponible dans une prochaine version">
              <ImagePlus /> Ajouter une photo
            </Button>
            <p className="mt-1 text-sm text-muted">L&apos;ajout de photos arrive avec la gestion des pièces jointes.</p>
          </div>
        </div>
      </Card>
      <div className="flex justify-end gap-2">
        <Button asChild variant="secondary">
          <Link href="/demandes">Annuler</Link>
        </Button>
        <Button type="submit" size="lg" loading={pending}>
          Envoyer la demande
        </Button>
      </div>
    </form>
  );
}
