"use client";

import Link from "next/link";
import { DataTable, type Column } from "@/components/ui/data";
import { PriorityIndicator, StatusBadge } from "@/components/ui/badge";
import type { RequestRow } from "@/lib/data/requests";
import { fmtRelative } from "@/lib/format";

const columns: Column<RequestRow>[] = [
  { key: "number", header: "N°", mono: true, render: (r) => <Link href={`/demandes/${r.id}`} className="font-semibold text-accent hover:underline">{r.number}</Link> },
  { key: "description", header: "Description", render: (r) => <span className="block max-w-[380px] truncate" title={r.description}>{r.description}</span> },
  { key: "equipment", header: "Équipement", render: (r) => (r.equipmentCode ? <span title={r.equipmentName ?? ""}><span className="font-mono text-sm">{r.equipmentCode}</span> <span className="text-muted">{r.equipmentName}</span></span> : "—") },
  { key: "urgency", header: "Urgence", render: (r) => <PriorityIndicator level={r.urgency} /> },
  { key: "requester", header: "Demandeur" },
  { key: "createdAt", header: "Créée", render: (r) => <time dateTime={new Date(r.createdAt).toISOString()} title={new Date(r.createdAt).toLocaleString("fr-FR")}>{fmtRelative(r.createdAt)}</time> },
  { key: "status", header: "Statut", render: (r) => <StatusBadge kind="work_request" status={r.status} /> },
];

export function RequestTable({ rows, empty }: { rows: RequestRow[]; empty: React.ReactNode }) {
  return <DataTable caption="Demandes d'intervention" columns={columns} rows={rows.map((r) => ({ ...r, overdue: r.urgency === 1 && (r.status === "new" || r.status === "info_requested") }))} empty={empty} />;
}
