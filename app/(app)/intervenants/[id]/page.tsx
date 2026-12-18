import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Pencil } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { getTechnician } from "@/lib/data/technicians";
import { todayParis } from "@/lib/data/planning";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Breadcrumb, Card, DescriptionList } from "@/components/ui/display";
import { fmtMinutes, fmtMoney } from "@/lib/format";
import { AbsencesPanel } from "./absences-panel";

export const metadata = { title: "Intervenant — Octopus" };

export default async function TechnicianPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("technicians", "read");
  const { id } = await params;
  const t = await getTechnician(user, id);
  if (!t) notFound();
  const canEdit = can(user, "technicians", "update");

  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Intervenants", href: "/intervenants" }, { label: t.fullName }]} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-[650]">
            <span className="break-words">{t.fullName}</span>
            {!t.active && <Badge tone="neutral">Inactif</Badge>}
          </h1>
          <p className="text-sm text-muted">{[t.siteName, t.team].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can(user, "planning", "read") && (
            <Button asChild variant="secondary">
              <Link href="/planning"><CalendarDays /> Planning</Link>
            </Button>
          )}
          {canEdit && (
            <Button asChild variant="secondary">
              <Link href={`/intervenants/${t.id}/modifier`}><Pencil /> Modifier</Link>
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card title="Informations">
          <DescriptionList
            cols={2}
            items={[
              { label: "Site", value: t.siteName },
              { label: "Équipe", value: t.team ?? "—" },
              { label: "Capacité par jour", value: fmtMinutes(t.capacityMinutes) },
              { label: "Coût horaire", value: t.hourlyCostCents ? fmtMoney(t.hourlyCostCents) : "—" },
              { label: "Compte Octopus", value: t.login ?? (t.imported ? "Aucun (créé par l'import)" : "Aucun") },
            ]}
          />
        </Card>
        <AbsencesPanel
          technicianId={t.id}
          absences={t.absences}
          today={todayParis()}
          canEdit={canEdit && t.active}
          showPlanningLink={can(user, "planning", "read")}
        />
      </div>
    </div>
  );
}
