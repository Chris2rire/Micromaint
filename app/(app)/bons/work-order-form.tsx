"use client";

import Link from "next/link";
import { useFormAction } from "@/lib/use-form-action";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/display";
import { EquipmentPicker, type PickerEquipment } from "@/components/equipment-picker";
import { createWorkOrderAction, type FormState } from "./actions";

export const typeOptions = [
  { value: "corrective", label: "Correctif" },
  { value: "preventive", label: "Préventif" },
  { value: "regulatory", label: "Réglementaire" },
  { value: "improvement", label: "Amélioration" },
];
export const priorityOptions = [
  { value: "1", label: "P1 — Urgente" },
  { value: "2", label: "P2 — Haute" },
  { value: "3", label: "P3 — Normale" },
  { value: "4", label: "P4 — Basse" },
];

export function NewWorkOrderForm({ equipment, technicians, defaultEquipment }: { equipment: PickerEquipment[]; technicians: { value: string; label: string }[]; defaultEquipment?: string }) {
  const [state, action, pending] = useFormAction<FormState>(createWorkOrderAction, {});
  const v = state.values ?? { equipmentId: defaultEquipment ?? "", woType: "corrective", priority: "3", plannedHours: "1" };
  const e = state.errors ?? {};
  return (
    <form onSubmit={action} className="flex max-w-[var(--mm-layout-form-max)] flex-col gap-5" noValidate>
      {Object.keys(e).length > 0 && <Alert tone="danger" title="Vérifiez les champs signalés" />}
      <Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Équipement" required className="sm:col-span-2" error={e.equipmentId}>
            <EquipmentPicker name="equipmentId" items={equipment} defaultValue={v.equipmentId} />
          </Field>
          <Field label="Intitulé" required className="sm:col-span-2" error={e.title}>
            <Input name="title" defaultValue={v.title} maxLength={160} placeholder="Ex. : Remplacer le roulement côté moteur" />
          </Field>
          <Field label="Type" required error={e.woType}>
            <NativeSelect name="woType" defaultValue={v.woType} options={typeOptions} />
          </Field>
          <Field label="Priorité" required error={e.priority}>
            <NativeSelect name="priority" defaultValue={v.priority} options={priorityOptions} />
          </Field>
          <Field label="Intervenant" help="Sans intervenant, le BT reste en brouillon." error={e.technicianId}>
            <NativeSelect name="technicianId" defaultValue={v.technicianId} placeholder="— À affecter plus tard —" options={technicians} />
          </Field>
          <Field label="Durée prévue" error={e.plannedMinutes}>
            <Input name="plannedHours" inputMode="decimal" defaultValue={v.plannedHours} suffix="h" className="tabular text-right" />
          </Field>
          <Field label="À faire avant le" error={e.dueAt}>
            <Input name="dueAt" type="datetime-local" defaultValue={v.dueAt} />
          </Field>
          <Field label="Description du travail" className="sm:col-span-2" error={e.description}>
            <Textarea name="description" defaultValue={v.description} rows={4} maxLength={8000} />
          </Field>
        </div>
      </Card>
      <div className="flex justify-end gap-2">
        <Button asChild variant="secondary">
          <Link href="/bons">Annuler</Link>
        </Button>
        <Button type="submit" loading={pending}>Créer le bon de travail</Button>
      </div>
    </form>
  );
}
