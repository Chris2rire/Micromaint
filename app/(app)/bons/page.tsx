import Link from "next/link";
import { ClipboardList, History, Plus, Search } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { listWorkOrders, type WoFilter } from "@/lib/data/workorders";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { FilterLink } from "@/components/filter-link";
import { WorkOrderList } from "./work-order-list";

export const metadata = { title: "Bons de travail — Octopus" };

const views = ["open", "mine", "late", "closed", "all"] as const;

export default async function WorkOrdersPage({ searchParams }: { searchParams: Promise<{ vue?: string; q?: string; type?: string }> }) {
  const user = await requirePermission("work_orders", "read");
  const sp = await searchParams;
  const defaultView = user.technicianId && !can(user, "work_orders", "create") ? "mine" : "open";
  const view = (views as readonly string[]).includes(sp.vue ?? "") ? (sp.vue as WoFilter["view"]) : defaultView;
  const rows = await listWorkOrders(user, { view, q: sp.q, type: sp.type });
  const extra = { q: sp.q, type: sp.type };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Bons de travail"
        description="Interventions à préparer, en cours et terminées."
        actions={
          can(user, "work_orders", "create") && (
            <>
              <Button asChild variant="secondary">
                <Link href="/import?type=historique"><History /> Importer l&apos;historique</Link>
              </Button>
              <Button asChild>
                <Link href="/bons/nouveau"><Plus /> Nouveau bon de travail</Link>
              </Button>
            </>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <form role="search" className="relative w-full max-w-xs">
          <label htmlFor="wo-q" className="sr-only">Rechercher un bon de travail</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input id="wo-q" name="q" defaultValue={sp.q} placeholder="N°, intitulé, équipement" className="h-9 w-full rounded-md border border-border-input bg-bg pl-9 pr-3 text-base max-lg:h-11" />
          <input type="hidden" name="vue" value={view} />
        </form>
        <nav aria-label="Vues" className="flex flex-wrap gap-2">
          <FilterLink param="vue" value="open" label="Ouverts" current={view} extra={extra} />
          {user.technicianId && <FilterLink param="vue" value="mine" label="Mes BT" current={view} extra={extra} />}
          <FilterLink param="vue" value="late" label="En retard" current={view} extra={extra} tone="danger" />
          <FilterLink param="vue" value="closed" label="Clôturés" current={view} extra={extra} />
          <FilterLink param="vue" value="all" label="Tous" current={view} extra={extra} />
        </nav>
      </div>
      <WorkOrderList
        rows={rows}
        empty={
          <EmptyState icon={<ClipboardList />} title={view === "late" ? "Aucun bon de travail en retard" : "Aucun bon de travail"}>
            {view === "mine" ? "Aucune intervention ne vous est affectée pour le moment." : sp.q ? "Aucun résultat pour cette recherche." : "Les bons de travail créés apparaîtront ici."}
          </EmptyState>
        }
      />
    </div>
  );
}
