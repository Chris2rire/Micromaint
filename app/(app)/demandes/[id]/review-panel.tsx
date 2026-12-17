"use client";

import * as React from "react";
import { useFormAction } from "@/lib/use-form-action";
import { useRouter } from "next/navigation";
import { Check, ClipboardPlus, MessageSquareMore, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/display";
import { Dialog, DialogClose } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { answerAction, convertAction, reviewAction, type FormState } from "../actions";

type Opt = { value: string; label: string };

export function ReviewPanel({
  id,
  status,
  canConvert,
  defaults,
  technicians,
}: {
  id: string;
  status: string;
  canConvert: boolean;
  defaults: { title: string; priority: string };
  technicians: Opt[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [dialog, setDialog] = React.useState<null | "reject" | "info" | "convert">(null);
  const [busy, setBusy] = React.useState(false);
  const [comment, setComment] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const review = async (action: "accept" | "reject" | "request_info") => {
    setBusy(true);
    setError(null);
    const r = await reviewAction(id, action, comment);
    setBusy(false);
    if ("error" in r && r.error) return setError(r.error);
    setDialog(null);
    setComment("");
    toast({ kind: "success", title: action === "accept" ? "Demande acceptée" : action === "reject" ? "Demande refusée" : "Complément demandé au demandeur" });
    router.refresh();
  };

  const convert = convertAction.bind(null, id);
  const [cState, cAction, cPending] = useFormAction<FormState>(convert, {});
  const cv = cState.values ?? { title: defaults.title, priority: defaults.priority, woType: "corrective", plannedHours: "1" };
  const ce = cState.errors ?? {};

  return (
    <Card title="Traiter la demande">
      <div className="flex flex-col gap-2">
        {canConvert && (
          <Button size="lg" onClick={() => setDialog("convert")}>
            <ClipboardPlus /> Créer le bon de travail
          </Button>
        )}
        {status !== "accepted" && (
          <Button variant="secondary" onClick={() => review("accept")} loading={busy && dialog === null}>
            <Check /> Accepter sans planifier
          </Button>
        )}
        <Button variant="secondary" onClick={() => (setError(null), setDialog("info"))}>
          <MessageSquareMore /> Demander une précision
        </Button>
        <Button variant="ghost" className="text-danger hover:bg-danger-soft" onClick={() => (setError(null), setDialog("reject"))}>
          <X /> Refuser
        </Button>
        {error && dialog === null && <Alert tone="danger" title={error} />}
      </div>

      <Dialog
        open={dialog === "reject" || dialog === "info"}
        onOpenChange={(o) => !o && setDialog(null)}
        busy={busy}
        size="sm"
        title={dialog === "reject" ? "Refuser la demande" : "Demander une précision"}
        description={dialog === "reject" ? "Le demandeur verra ce motif." : "Le demandeur pourra répondre depuis sa demande."}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" disabled={busy}>Annuler</Button>
            </DialogClose>
            <Button variant={dialog === "reject" ? "danger" : "primary"} loading={busy} onClick={() => review(dialog === "reject" ? "reject" : "request_info")}>
              {dialog === "reject" ? "Refuser la demande" : "Envoyer la question"}
            </Button>
          </>
        }
      >
        <Field label={dialog === "reject" ? "Motif du refus" : "Votre question"} required error={error ?? undefined}>
          <Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} autoFocus />
        </Field>
      </Dialog>

      <Dialog open={dialog === "convert"} onOpenChange={(o) => !o && setDialog(null)} busy={cPending} size="md" title="Créer le bon de travail" description="La description de la demande est reprise dans le bon de travail.">
        <form onSubmit={cAction} className="flex flex-col gap-4" noValidate>
          {cState.error && <Alert tone="danger" title={cState.error} />}
          <Field label="Intitulé" required error={ce.title}>
            <Input name="title" defaultValue={cv.title} maxLength={160} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type" required error={ce.woType}>
              <NativeSelect
                name="woType"
                defaultValue={cv.woType}
                options={[
                  { value: "corrective", label: "Correctif" },
                  { value: "improvement", label: "Amélioration" },
                  { value: "regulatory", label: "Réglementaire" },
                  { value: "preventive", label: "Préventif" },
                ]}
              />
            </Field>
            <Field label="Priorité" required error={ce.priority}>
              <NativeSelect
                name="priority"
                defaultValue={cv.priority}
                options={[
                  { value: "1", label: "P1 — Urgente" },
                  { value: "2", label: "P2 — Haute" },
                  { value: "3", label: "P3 — Normale" },
                  { value: "4", label: "P4 — Basse" },
                ]}
              />
            </Field>
            <Field label="Intervenant" help="Sans intervenant, le BT reste en brouillon." error={ce.technicianId}>
              <NativeSelect name="technicianId" defaultValue={cv.technicianId} placeholder="— À affecter plus tard —" options={technicians} />
            </Field>
            <Field label="Durée prévue" error={ce.plannedMinutes}>
              <Input name="plannedHours" inputMode="decimal" defaultValue={cv.plannedHours} suffix="h" className="tabular text-right" />
            </Field>
            <Field label="À faire avant le" className="sm:col-span-2" error={ce.dueAt}>
              <Input name="dueAt" type="datetime-local" defaultValue={cv.dueAt} />
            </Field>
          </div>
          <div className="-mx-5 -mb-4 mt-2 flex justify-end gap-2 border-t border-border bg-surface px-5 py-3">
            <DialogClose asChild>
              <Button variant="secondary" disabled={cPending}>Annuler</Button>
            </DialogClose>
            <Button type="submit" loading={cPending}>
              Créer le bon de travail
            </Button>
          </div>
        </form>
      </Dialog>
    </Card>
  );
}

export function AnswerPanel({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  return (
    <Card title="Répondre">
      <form
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const r = await answerAction(id, text);
          setBusy(false);
          if ("error" in r && r.error) return setError(r.error);
          toast({ kind: "success", title: "Réponse envoyée" });
          setText("");
          router.refresh();
        }}
      >
        <Field label="Votre précision" required error={error ?? undefined}>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} />
        </Field>
        <Button type="submit" loading={busy}>Envoyer</Button>
      </form>
    </Card>
  );
}
