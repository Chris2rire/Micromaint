"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarOff, Trash2 } from "lucide-react";
import { absenceReasons } from "@/lib/absence-reasons";
import type { Absence } from "@/lib/data/technicians";
import { useFormAction } from "@/lib/use-form-action";
import { Button, IconButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, Card } from "@/components/ui/display";
import { Field, Input, NativeSelect } from "@/components/ui/field";
import { Dialog } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { addAbsenceAction, deleteAbsenceAction, type FormState } from "../actions";

const longDay = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const at = (d: string) => new Date(`${d}T12:00:00Z`);
const mondayOf = (d: string) => {
  const x = at(d);
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
};
const period = (a: Absence) =>
  a.startsOn === a.endsOn ? `Le ${longDay.format(at(a.startsOn))}` : `Du ${longDay.format(at(a.startsOn))} au ${longDay.format(at(a.endsOn))}`;

export function AbsencesPanel({
  technicianId,
  absences,
  today,
  canEdit,
  showPlanningLink,
}: {
  technicianId: string;
  absences: Absence[];
  today: string;
  canEdit: boolean;
  showPlanningLink: boolean;
}) {
  const toast = useToast();
  const [formKey, setFormKey] = React.useState(0);
  const [reason, setReason] = React.useState("");
  const [toDelete, setToDelete] = React.useState<Absence | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [showPast, setShowPast] = React.useState(false);

  const [state, onSubmit, pending] = useFormAction<FormState>(async (s, f) => {
    const r = await addAbsenceAction(technicianId, s, f);
    if (r.ok) {
      toast({ kind: r.info ? "info" : "success", title: "Absence enregistrée", description: r.info });
      setFormKey((k) => k + 1);
      setReason("");
    }
    return r;
  }, {});
  const v = state.ok ? {} : (state.values ?? {});
  const e = state.ok ? {} : (state.errors ?? {});

  const upcoming = absences.filter((a) => a.endsOn >= today).sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const past = absences.filter((a) => a.endsOn < today);

  const row = (a: Absence) => {
    const current = a.startsOn <= today && a.endsOn >= today;
    const isPast = a.endsOn < today;
    return (
      <li key={a.id} className="flex items-start gap-3 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium first-letter:uppercase">{period(a)}</p>
          <p className="text-sm text-muted">
            {a.reason ?? "Sans motif"} · {a.days} jour{a.days > 1 ? "s" : ""}
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            {current && <Badge tone="warning" dot>En cours</Badge>}
            {!isPast && a.plannedCount > 0 && (
              <Badge tone="danger">
                {a.plannedCount} BT prévu{a.plannedCount > 1 ? "s" : ""} pendant l&apos;absence
              </Badge>
            )}
            {!isPast && a.plannedCount > 0 && showPlanningLink && (
              <Link href={`/planning?semaine=${mondayOf(a.startsOn)}`} className="text-sm font-medium text-accent hover:underline">
                Replanifier
              </Link>
            )}
          </div>
        </div>
        {canEdit && (
          <IconButton label={`Supprimer l'absence : ${period(a)}`} icon={<Trash2 />} size="sm" onClick={() => setToDelete(a)} />
        )}
      </li>
    );
  };

  return (
    <Card title="Absences">
      {canEdit && (
        <form key={formKey} onSubmit={onSubmit} className="mb-4 rounded-md border border-border bg-surface p-3" noValidate>
          <h4 className="mb-3 text-base font-semibold">Ajouter une absence</h4>
          {state.error && (
            <div className="mb-3">
              <Alert tone="danger" title="Absence non enregistrée">{state.error}</Alert>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="Du" required error={e.startsOn}>
              <Input type="date" name="startsOn" defaultValue={v.startsOn ?? today} />
            </Field>
            <Field label="Au" required error={e.endsOn} help="Dernier jour d'absence inclus.">
              <Input type="date" name="endsOn" defaultValue={v.endsOn ?? today} />
            </Field>
            <Field label="Motif" required error={e.reason}>
              <NativeSelect
                name="reason"
                value={reason || v.reason || ""}
                onChange={(ev) => setReason(ev.target.value)}
                placeholder="Choisir…"
                options={absenceReasons.map((r) => ({ value: r, label: r }))}
              />
            </Field>
            <Field label="Précision" required={(reason || v.reason) === "Autre"} error={e.detail}>
              <Input name="detail" defaultValue={v.detail} maxLength={120} placeholder={(reason || v.reason) === "Autre" ? "Motif de l'absence" : "Facultatif"} />
            </Field>
          </div>
          <div className="mt-3 flex justify-end">
            <Button type="submit" aria-busy={pending || undefined} disabled={pending}>
              {pending ? "Enregistrement…" : "Ajouter l'absence"}
            </Button>
          </div>
        </form>
      )}

      <h4 className="text-sm font-semibold uppercase tracking-wide text-muted">En cours et à venir</h4>
      {upcoming.length === 0 ? (
        <p className="flex items-center gap-2 py-4 text-base text-muted">
          <CalendarOff className="size-5" aria-hidden /> Aucune absence prévue.
        </p>
      ) : (
        <ul className="divide-y divide-border">{upcoming.map(row)}</ul>
      )}

      {past.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <button
            type="button"
            aria-expanded={showPast}
            onClick={() => setShowPast((s) => !s)}
            className="text-sm font-medium text-accent hover:underline"
          >
            {showPast ? "Masquer" : "Afficher"} les absences passées ({past.length})
          </button>
          {showPast && <ul className="divide-y divide-border">{past.map(row)}</ul>}
        </div>
      )}

      {toDelete && (
        <Dialog
          open
          onOpenChange={(o) => !o && setToDelete(null)}
          busy={deleting}
          size="sm"
          title="Supprimer cette absence ?"
          description={`${period(toDelete)} · ${toDelete.reason ?? "Sans motif"}`}
          footer={
            <>
              <Button variant="secondary" disabled={deleting} onClick={() => setToDelete(null)}>Annuler</Button>
              <Button
                variant="danger"
                aria-busy={deleting || undefined}
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  const r = await deleteAbsenceAction(technicianId, toDelete.id);
                  setDeleting(false);
                  if ("error" in r) toast({ kind: "error", title: "Suppression impossible", description: r.error });
                  else toast({ kind: "success", title: "Absence supprimée" });
                  setToDelete(null);
                }}
              >
                Supprimer
              </Button>
            </>
          }
        />
      )}
    </Card>
  );
}
