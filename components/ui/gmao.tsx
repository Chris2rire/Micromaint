"use client";

import * as React from "react";
import { CalendarClock, Cog, Pause, Play, UploadCloud, FileText, X, User } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "./button";
import { PriorityIndicator, StatusBadge } from "./badge";
import { statusLabels } from "./badge";

/* ---------------- WorkOrderCard ---------------- */

export type WorkOrderSummary = {
  number: string;
  title: string;
  equipment: string;
  priority: 1 | 2 | 3 | 4;
  status: keyof typeof statusLabels.work_order;
  due: string;
  technician?: string;
  type: "corrective" | "preventive" | "regulatory";
  overdue?: boolean;
};

const typeBar = { corrective: "bg-accent", preventive: "bg-info", regulatory: "bg-warning-strong" };
const typeLabel = { corrective: "Correctif", preventive: "Préventif", regulatory: "Réglementaire" };

export function WorkOrderCard({ wo, compact }: { wo: WorkOrderSummary; compact?: boolean }) {
  const initials = wo.technician?.split(" ").map((p) => p[0]).join("").slice(0, 2);
  return (
    <article className="relative flex flex-col gap-1.5 overflow-hidden rounded-md border border-border bg-bg py-2.5 pl-4 pr-3 shadow-card">
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", typeBar[wo.type])} />
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-sm text-muted">{wo.number}</span>
        <StatusBadge kind="work_order" status={wo.status} />
      </div>
      <p className="font-semibold leading-snug">{wo.title}</p>
      {!compact && (
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <Cog className="size-3.5" aria-hidden />
          {wo.equipment} · {typeLabel[wo.type]}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <PriorityIndicator level={wo.priority} />
        <span className={cn("flex items-center gap-1 text-sm tabular", wo.overdue ? "font-semibold text-danger" : "text-muted")}>
          <CalendarClock className="size-3.5" aria-hidden />
          {wo.overdue && <span className="sr-only">En retard, échéance </span>}
          {wo.due}
        </span>
      </div>
      {!compact && (
        <div className="flex items-center gap-2 text-sm text-muted">
          {wo.technician ? (
            <>
              <span aria-hidden className="flex size-6 items-center justify-center rounded-pill bg-neutral-soft text-xs font-semibold text-neutral">
                {initials}
              </span>
              {wo.technician}
            </>
          ) : (
            <>
              <User className="size-4" aria-hidden /> Non affecté
            </>
          )}
        </div>
      )}
    </article>
  );
}

/* ---------------- LaborTimer ---------------- */

export function LaborTimer({ initialSeconds = 0, otherRunning }: { initialSeconds?: number; otherRunning?: string }) {
  const [running, setRunning] = React.useState(false);
  const [secs, setSecs] = React.useState(initialSeconds);
  const [kind, setKind] = React.useState<"work" | "travel">("work");
  React.useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  const fmt = `${String(Math.floor(secs / 3600)).padStart(2, "0")}:${String(Math.floor((secs % 3600) / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  if (otherRunning)
    return (
      <div className="rounded-md border border-warning/30 bg-warning-soft p-3 text-base">
        Vous avez déjà un chronomètre ouvert sur <a className="font-mono font-semibold text-accent underline" href="#">{otherRunning}</a>. Arrêtez-le avant d&apos;en démarrer un autre.
      </div>
    );
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface p-3">
      <div role="radiogroup" aria-label="Type de temps" className="flex rounded-md border border-border-strong bg-bg p-0.5">
        {(["work", "travel"] as const).map((k) => (
          <button
            key={k}
            role="radio"
            aria-checked={kind === k}
            disabled={running}
            onClick={() => setKind(k)}
            className={cn("h-9 rounded-sm px-3 text-base font-medium max-lg:h-10", kind === k ? "bg-accent-soft text-accent" : "text-muted hover:text-text", "disabled:opacity-60")}
          >
            {k === "work" ? "Travail" : "Trajet"}
          </button>
        ))}
      </div>
      <span className="flex items-center gap-2 font-mono text-xl tabular" aria-live="off">
        {running && <span aria-hidden className="size-2.5 rounded-pill bg-success animate-[mm-pulse_1.2s_ease-in-out_infinite]" />}
        {fmt}
      </span>
      <Button size="lg" variant={running ? "danger" : "primary"} onClick={() => setRunning(!running)} className="ml-auto">
        {running ? <Pause /> : <Play />}
        {running ? "Arrêter" : "Démarrer"}
      </Button>
    </div>
  );
}

/* ---------------- FileUpload ---------------- */

export type UploadItem = { name: string; size: string; progress?: number; error?: string };

export function FileUpload({ items = [], dragging }: { items?: UploadItem[]; dragging?: boolean }) {
  const [over, setOver] = React.useState(false);
  const active = dragging || over;
  return (
    <div className="flex flex-col gap-2">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-1 rounded-md border-2 border-dashed px-4 py-6 text-center transition-colors",
          active ? "border-accent bg-accent-soft" : "border-border-strong bg-surface hover:border-muted",
        )}
      >
        <UploadCloud className={cn("size-6", active ? "text-accent" : "text-muted")} aria-hidden />
        <span className="font-medium">Déposez des photos ou des documents ici</span>
        <span className="text-sm text-muted">ou cliquez pour choisir · 25 Mo maximum par fichier</span>
        <input type="file" multiple className="sr-only" accept="image/*,application/pdf" />
      </label>
      {items.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {items.map((f) => (
            <li key={f.name} className={cn("flex items-center gap-3 rounded-md border px-3 py-2", f.error ? "border-danger/40 bg-danger-soft" : "border-border bg-bg")}>
              <FileText className={cn("size-5 shrink-0", f.error ? "text-danger" : "text-muted")} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-medium">{f.name}</p>
                {f.error ? (
                  <p className="text-sm font-medium text-danger">{f.error}</p>
                ) : f.progress !== undefined && f.progress < 100 ? (
                  <div role="progressbar" aria-label={`Envoi de ${f.name}`} aria-valuenow={f.progress} aria-valuemin={0} aria-valuemax={100} className="mt-1 h-1 overflow-hidden rounded-pill bg-surface-sunken">
                    <div className="h-full bg-accent" style={{ width: `${f.progress}%` }} />
                  </div>
                ) : (
                  <p className="text-sm text-muted tabular">{f.size}</p>
                )}
              </div>
              <button aria-label={`Retirer ${f.name}`} className="rounded-sm p-1 text-muted hover:bg-surface-sunken">
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
