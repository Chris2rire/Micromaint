import Link from "next/link";
import { ArrowRight, ClipboardList, Inbox, Plus } from "lucide-react";
import { can, requireUser } from "@/lib/auth";
import { dashboardKpis } from "@/lib/data/dashboard";
import { listRequests } from "@/lib/data/requests";
import { listWorkOrders, type WorkOrderRow } from "@/lib/data/workorders";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, KpiCard, PageHeader } from "@/components/ui/display";
import { PriorityIndicator, StatusBadge } from "@/components/ui/badge";
import { fmtDate, fmtMinutes, fmtRelative } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata = { title: "Accueil — Micromaint" };

function greeting(name: string) {
  const h = Number(new Intl.DateTimeFormat("fr-FR", { hour: "numeric", hourCycle: "h23", timeZone: process.env.NEXT_PUBLIC_TZ ?? "Europe/Paris" }).format(new Date()));
  return `${h >= 18 ? "Bonsoir" : "Bonjour"} ${name.split(" ")[0]}`;
}

export default async function HomePage() {
  const user = await requireUser();
  const isReviewer = can(user, "work_requests", "update");
  const seesWo = can(user, "work_orders", "read");
  const today = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: process.env.NEXT_PUBLIC_TZ ?? "Europe/Paris" }).format(new Date());

  // Demandeur : sa propre activité seulement.
  if (!seesWo) {
    const mine = (await listRequests(user)).slice(0, 8);
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={greeting(user.fullName)} description={`Nous sommes ${today}.`} />
        <Card>
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-lg font-semibold">Un problème sur une machine ou un bâtiment ?</p>
              <p className="text-muted">Signalez-le au service maintenance en moins d&apos;une minute.</p>
            </div>
            <Button asChild size="lg">
              <Link href="/demandes/nouvelle"><Plus /> Signaler un problème</Link>
            </Button>
          </div>
        </Card>
        <Card title="Mes dernières demandes" actions={<Link href="/demandes" className="text-sm font-semibold text-accent hover:underline">Tout voir</Link>}>
          {mine.length === 0 ? (
            <EmptyState icon={<Inbox />} title="Aucune demande pour l'instant">Vos signalements et leur suivi apparaîtront ici.</EmptyState>
          ) : (
            <ul className="divide-y divide-border">
              {mine.map((r) => (
                <li key={r.id}>
                  <Link href={`/demandes/${r.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 hover:bg-surface max-lg:py-3">
                    <span className="font-mono text-sm text-muted">{r.number}</span>
                    <span className="min-w-0 flex-1 truncate">{r.description}</span>
                    <StatusBadge kind="work_request" status={r.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    );
  }

  const [k, mine, late, todo] = await Promise.all([
    dashboardKpis(user),
    user.technicianId ? listWorkOrders(user, { view: "mine" }) : Promise.resolve([]),
    listWorkOrders(user, { view: "late" }),
    isReviewer ? listRequests(user, { status: "new" }) : Promise.resolve([]),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={greeting(user.fullName)} description={`Nous sommes ${today}.`} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {isReviewer && <LinkKpi href="/demandes" label="Demandes à traiter" value={k.requestsTodo} tone={k.requestsTodo ? "warning" : undefined} />}
        <LinkKpi href="/bons" label="Bons de travail ouverts" value={k.openWo} />
        <LinkKpi href="/bons?vue=late" label="En retard" value={k.lateWo} tone={k.lateWo ? "danger" : undefined} />
        <LinkKpi href="/equipements?vue=liste&statut=stopped" label="Équipements à l'arrêt" value={k.stopped} tone={k.stopped ? "danger" : undefined} />
        {!isReviewer && <KpiCard label="Temps saisi (7 jours)" value={fmtMinutes(k.hours7)} />}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {user.technicianId && (
          <Card title="Mes interventions" actions={<Link href="/bons?vue=mine" className="text-sm font-semibold text-accent hover:underline">Tout voir</Link>}>
            <WoList rows={mine.slice(0, 6)} empty="Aucune intervention ne vous est affectée." />
          </Card>
        )}
        {isReviewer && (
          <Card title="Demandes à traiter" actions={<Link href="/demandes" className="text-sm font-semibold text-accent hover:underline">Tout voir</Link>}>
            {todo.length === 0 ? (
              <EmptyState icon={<Inbox />} title="Rien à traiter">Les nouveaux signalements apparaîtront ici.</EmptyState>
            ) : (
              <ul className="divide-y divide-border">
                {todo.slice(0, 6).map((r) => (
                  <li key={r.id}>
                    <Link href={`/demandes/${r.id}`} className="flex flex-col gap-0.5 py-2.5 hover:bg-surface">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm text-muted">
                          <span className="font-mono">{r.number}</span> · {r.equipmentCode ?? "—"} · {fmtRelative(r.createdAt)}
                        </span>
                        <PriorityIndicator level={r.urgency} />
                      </span>
                      <span className="truncate">{r.description}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
        <Card title="Bons de travail en retard" actions={<Link href="/bons?vue=late" className="text-sm font-semibold text-accent hover:underline">Tout voir</Link>}>
          <WoList rows={late.slice(0, 6)} empty="Aucun retard. Bravo à l'équipe !" />
        </Card>
        <Card title="Activité des 30 derniers jours">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-muted">BT clôturés</p>
              <p className="text-2xl font-bold tabular">{k.closed30}</p>
            </div>
            <div>
              <p className="text-sm text-muted">Temps saisi (7 derniers jours)</p>
              <p className="text-2xl font-bold tabular">{fmtMinutes(k.hours7)}</p>
            </div>
          </div>
          <p className="mt-3 text-sm text-muted">
            Les indicateurs détaillés (MTBF, MTTR, disponibilité, coûts) arrivent avec l&apos;écran Indicateurs.
          </p>
        </Card>
      </div>
    </div>
  );
}

function LinkKpi({ href, label, value, tone }: { href: string; label: string; value: number; tone?: "warning" | "danger" }) {
  return (
    <Link href={href} className="group flex flex-col gap-1 rounded-lg border border-border bg-bg p-4 shadow-card hover:border-border-strong">
      <span className="flex items-center justify-between text-sm font-medium text-muted">
        {label}
        <ArrowRight className="size-4 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
      </span>
      <span className={cn("text-kpi font-bold tabular", tone === "danger" && "text-danger", tone === "warning" && "text-warning")}>{value}</span>
    </Link>
  );
}

function WoList({ rows, empty }: { rows: WorkOrderRow[]; empty: string }) {
  if (rows.length === 0) return <EmptyState icon={<ClipboardList />} title={empty} />;
  return (
    <ul className="divide-y divide-border">
      {rows.map((w) => (
        <li key={w.id}>
          <Link href={`/bons/${w.id}`} className="flex flex-col gap-0.5 py-2.5 hover:bg-surface">
            <span className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted">
                <span className="font-mono">{w.number}</span> · {w.equipmentCode ?? "—"}
              </span>
              <StatusBadge kind="work_order" status={w.status} />
            </span>
            <span className="truncate font-medium">{w.title}</span>
            <span className="flex items-center justify-between gap-2 text-sm">
              <PriorityIndicator level={w.priority} />
              <span className={cn(w.overdue ? "font-semibold text-danger" : "text-muted")}>{w.dueAt ? `Échéance ${fmtDate(w.dueAt)}` : "Sans échéance"}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
