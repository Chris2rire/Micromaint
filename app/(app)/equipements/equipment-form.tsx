"use client";

import * as React from "react";
import Link from "next/link";
import { useFormAction } from "@/lib/use-form-action";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/display";
import { saveEquipmentAction, type EquipmentFormState } from "./actions";

type Refs = {
  sites: { id: string; name: string }[];
  locations: { id: string; siteId: string; label: string }[];
  families: { id: string; name: string }[];
  parents: { id: string; siteId: string; code: string; name: string }[];
};

export function EquipmentForm({ refs, initial, id }: { refs: Refs; initial: Record<string, string>; id?: string }) {
  const [state, action, pending] = useFormAction<EquipmentFormState>(saveEquipmentAction, {});
  const v = state.values ?? initial;
  const e = state.errors ?? {};
  const [siteId, setSiteId] = React.useState(v.siteId ?? refs.sites[0]?.id ?? "");
  const errCount = Object.keys(e).length;

  return (
    <form onSubmit={action} className="flex max-w-[var(--mm-layout-form-max)] flex-col gap-5" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {errCount > 0 && (
        <Alert tone="danger" title={errCount > 1 ? `${errCount} champs sont à corriger` : "Un champ est à corriger"} />
      )}

      <Card title="Identification">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Code" required help="Unique sur le site. Ex. : PMP-012" error={e.code}>
            <Input name="code" defaultValue={v.code} maxLength={40} className="font-mono" autoFocus={!id} />
          </Field>
          <Field label="Nom" required error={e.name}>
            <Input name="name" defaultValue={v.name} maxLength={120} />
          </Field>
          <Field label="Site" required error={e.siteId}>
            <NativeSelect name="siteId" value={siteId} onChange={(ev) => setSiteId(ev.target.value)} options={refs.sites.map((s) => ({ value: s.id, label: s.name }))} />
          </Field>
          <Field label="Emplacement" error={e.locationId}>
            <NativeSelect
              key={siteId}
              name="locationId"
              defaultValue={v.siteId === siteId ? v.locationId : ""}
              placeholder="— Aucun —"
              options={refs.locations.filter((l) => l.siteId === siteId).map((l) => ({ value: l.id, label: l.label }))}
            />
          </Field>
          <Field label="Famille" error={e.familyId}>
            <NativeSelect name="familyId" defaultValue={v.familyId} placeholder="— Aucune —" options={refs.families.map((f) => ({ value: f.id, label: f.name }))} />
          </Field>
          <Field label="Équipement parent" help="Pour un sous-ensemble (ex. : moteur d'une machine)." error={e.parentId}>
            <NativeSelect
              key={`p-${siteId}`}
              name="parentId"
              defaultValue={v.parentId}
              placeholder="— Aucun —"
              options={refs.parents.filter((p) => p.siteId === siteId && p.id !== id).map((p) => ({ value: p.id, label: `${p.code} — ${p.name}` }))}
            />
          </Field>
          <Field label="Criticité" required help="1 = un arrêt bloque la production." error={e.criticality}>
            <NativeSelect
              name="criticality"
              defaultValue={v.criticality ?? "2"}
              options={[
                { value: "1", label: "1 — Critique" },
                { value: "2", label: "2 — Importante" },
                { value: "3", label: "3 — Moyenne" },
                { value: "4", label: "4 — Faible" },
              ]}
            />
          </Field>
          <Field label="État" required error={e.status}>
            <NativeSelect
              name="status"
              defaultValue={v.status ?? "active"}
              options={[
                { value: "active", label: "En service" },
                { value: "stopped", label: "À l'arrêt" },
                { value: "scrapped", label: "Réformé" },
              ]}
            />
          </Field>
        </div>
      </Card>

      <Card title="Caractéristiques">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Fabricant" error={e.manufacturer}>
            <Input name="manufacturer" defaultValue={v.manufacturer} maxLength={200} />
          </Field>
          <Field label="Modèle" error={e.model}>
            <Input name="model" defaultValue={v.model} maxLength={200} />
          </Field>
          <Field label="N° de série" error={e.serialNumber}>
            <Input name="serialNumber" defaultValue={v.serialNumber} maxLength={200} className="font-mono" />
          </Field>
          <Field label="Date de mise en service" error={e.commissionedOn}>
            <Input name="commissionedOn" type="date" defaultValue={v.commissionedOn} />
          </Field>
          <Field label="Valeur d'achat" error={e.purchaseValue}>
            <Input name="purchaseValue" inputMode="decimal" defaultValue={v.purchaseValue} suffix="€" className="tabular text-right" />
          </Field>
          <Field label="Notes" className="sm:col-span-2" error={e.notes}>
            <Textarea name="notes" defaultValue={v.notes} maxLength={4000} />
          </Field>
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <Button asChild variant="secondary">
          <Link href={id ? `/equipements/${id}` : "/equipements"}>Annuler</Link>
        </Button>
        <Button type="submit" loading={pending}>
          {id ? "Enregistrer les modifications" : "Créer l'équipement"}
        </Button>
      </div>
    </form>
  );
}
