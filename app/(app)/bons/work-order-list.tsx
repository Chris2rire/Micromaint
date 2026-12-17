"use client";

import Link from "next/link";
import { CalendarClock, Cog, User } from "lucide-react";
import { DataTable, type Column } from "@/components/ui/data";
import { Badge, PriorityIndicator, StatusBadge } from "@/components/ui/badge";
import type { WorkOrderRow } from "@/lib/data/workorders";
import { fmtDate, fmtMinutes, woTypeLabel } from "@/lib/format";
import { cn } from "@/lib/cn";

const typeTone = { corrective: "accent", preventive: "info", regulatory: "warning", improvement: "neutral" } as const;

const columns: Column<WorkOrderRow>[] = [
  { key: "number", header: "N°", mono: true, render: (r) => <Link href={`/bons/${r.id}`} className="font-semibold text-accent hover:underline">{r.number}</Link> },
  { key: "title", header: "Intitulé", render: (r) => <span className="block max-w-[320px] truncate" title={r.title}>{r.title}</span> },
  { key: "equipment", header: "Équipement", render: (r) => (r.equipmentCode ? <span className="font-mono text-sm" title={r.equipmentName ?? ""}>{r.equipmentCode}</span> : "—") },
  { key: "woType", header: "Type", render: (r) => <Badge tone={typeTone[r.woType]}>{woTypeLabel[r.woType]}</Badge> },
  { key: "priority", header: "Priorité", render: (r) => <PriorityIndicator level={r.priority} /> },
  { key: "technician", header: "Intervenant", render: (r) => r.technician ?? <span className="text-muted">Non affecté</span> },
  { key: "dueAt", header: "Échéance", align: "right", render: (r) => <span className={cn(r.overdue && "font-semibold text-danger")}>{r.overdue && <span className="sr-only">En retard : </span>}{fmtDate(r.dueAt)}</span> },
  { key: "plannedMinutes", header: "Prévu", align: "right", render: (r) => (r.plannedMinutes ? fmtMinutes(r.plannedMinutes) : "—") },
  { key: "status", header: "Statut", render: (r) => <StatusBadge kind="work_order" status={r.status} /> },
];

/** Tableau sur grand écran, cartes sur tablette et téléphone. */
export function WorkOrderList({ rows, empty }: { rows: WorkOrderRow[]; empty: React.ReactNode }) {
  return (
    <>
      <div className="max-lg:hidden">
        <DataTable caption="Bons de travail" columns={columns} rows={rows} empty={empty} />
      </div>
      <div className="lg:hidden">
        {rows.length === 0 ? (
          <div className="rounded-lg border border-border bg-bg">{empty}</div>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/bons/${r.id}`} className={cn("relative flex flex-col gap-1.5 overflow-hidden rounded-md border border-border bg-bg py-3 pl-4 pr-3 shadow-card active:bg-surface", r.overdue && "border-danger/40")}>
                  <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", { corrective: "bg-accent", preventive: "bg-info", regulatory: "bg-warning-strong", improvement: "bg-neutral" }[r.woType])} />
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm text-muted">{r.number}</span>
                    <StatusBadge kind="work_order" status={r.status} />
                  </span>
                  <span className="font-semibold leading-snug">{r.title}</span>
                  {r.equipmentCode && (
                    <span className="flex items-center gap-1.5 text-sm text-muted">
                      <Cog className="size-3.5" aria-hidden /> <span className="font-mono">{r.equipmentCode}</span> {r.equipmentName}
                    </span>
                  )}
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <PriorityIndicator level={r.priority} />
                    <span className={cn("flex items-center gap-1 text-sm", r.overdue ? "font-semibold text-danger" : "text-muted")}>
                      <CalendarClock className="size-3.5" aria-hidden /> {r.overdue && "En retard · "}{fmtDate(r.dueAt)}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 text-sm text-muted">
                    <User className="size-3.5" aria-hidden /> {r.technician ?? "Non affecté"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
