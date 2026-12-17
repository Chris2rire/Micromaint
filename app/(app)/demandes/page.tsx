import Link from "next/link";
import { Inbox, Plus, Search } from "lucide-react";
import { can, requireUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { listRequests } from "@/lib/data/requests";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { FilterLink } from "@/components/filter-link";
import { RequestTable } from "./request-table";

export const metadata = { title: "Demandes d'intervention — Micromaint" };

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ statut?: string; q?: string }> }) {
  const user = await requireUser();
  const reviewer = can(user, "work_requests", "read");
  if (!reviewer && !can(user, "work_requests", "read_own")) redirect("/acces-refuse");
  const sp = await searchParams;
  // Par défaut, le responsable voit ce qui est à traiter ; le demandeur voit toutes ses demandes.
  const statut = sp.statut ?? (reviewer ? "todo" : undefined);
  const rows = await listRequests(user, { status: statut === "toutes" ? undefined : statut, q: sp.q });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={reviewer ? "Demandes d'intervention" : "Mes demandes"}
        description={reviewer ? "Examinez les signalements et transformez-les en bons de travail." : "Suivez les problèmes que vous avez signalés."}
        actions={
          can(user, "work_requests", "create") && (
            <Button asChild>
              <Link href="/demandes/nouvelle"><Plus /> Nouvelle demande</Link>
            </Button>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <form role="search" className="relative w-full max-w-xs">
          <label htmlFor="rq-q" className="sr-only">Rechercher une demande</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input id="rq-q" name="q" defaultValue={sp.q} placeholder="N°, équipement, texte" className="h-9 w-full rounded-md border border-border-input bg-bg pl-9 pr-3 text-base max-lg:h-11" />
          {statut && <input type="hidden" name="statut" value={statut} />}
        </form>
        {reviewer && <FilterLink param="statut" value="todo" label="À traiter" current={statut} extra={{ q: sp.q }} />}
        <FilterLink param="statut" value="info_requested" label="Complément demandé" current={statut} extra={{ q: sp.q }} />
        <FilterLink param="statut" value="converted" label="Transformées en BT" current={statut} extra={{ q: sp.q }} />
        <FilterLink param="statut" value="rejected" label="Refusées" current={statut} extra={{ q: sp.q }} />
        {reviewer && <FilterLink param="statut" value="toutes" label="Toutes" current={statut} extra={{ q: sp.q }} />}
      </div>
      <RequestTable
        rows={rows}
        empty={
          <EmptyState
            icon={<Inbox />}
            title={statut === "todo" ? "Aucune demande à traiter" : "Aucune demande"}
            action={sp.q || (sp.statut && sp.statut !== "todo") ? <Button asChild variant="secondary"><Link href="/demandes">Effacer les filtres</Link></Button> : undefined}
          >
            {statut === "todo" ? "Tout est à jour. Les nouveaux signalements apparaîtront ici." : "Aucune demande ne correspond à ces critères."}
          </EmptyState>
        }
      />
    </div>
  );
}
