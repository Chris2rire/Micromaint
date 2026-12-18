import Link from "next/link";
import { FileSpreadsheet, Plus, Search } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { equipmentTree, listEquipment } from "@/lib/data/equipment";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/display";
import { Tree } from "@/components/ui/data";
import { EquipmentTable } from "./equipment-table";
import { FilterLink } from "@/components/filter-link";
import { cn } from "@/lib/cn";

export const metadata = { title: "Équipements — Octopus" };

export default async function EquipmentPage({ searchParams }: { searchParams: Promise<{ q?: string; statut?: string; vue?: string }> }) {
  const user = await requirePermission("equipment", "read");
  const sp = await searchParams;
  const vue = sp.vue === "liste" ? "liste" : "arbre";
  const canCreate = can(user, "equipment", "create");
  const searching = !!sp.q || !!sp.statut;
  const showList = vue === "liste" || searching;

  const [rows, tree] = await Promise.all([
    showList ? listEquipment(user, { q: sp.q, status: sp.statut }) : Promise.resolve([]),
    showList ? Promise.resolve([]) : equipmentTree(user),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Équipements"
        description="Le patrimoine de vos sites : machines, installations et leurs sous-ensembles."
        actions={
          canCreate && (
            <>
              <Button asChild variant="secondary">
                <Link href="/import?type=equipements">
                  <FileSpreadsheet /> Importer
                </Link>
              </Button>
              <Button asChild>
                <Link href="/equipements/nouveau">
                  <Plus /> Nouvel équipement
                </Link>
              </Button>
            </>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <form className="relative w-full max-w-sm" role="search">
          <label className="sr-only" htmlFor="eq-q">Rechercher un équipement</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            id="eq-q"
            name="q"
            defaultValue={sp.q}
            placeholder="Code, nom ou n° de série"
            className="h-9 w-full rounded-md border border-border-input bg-bg pl-9 pr-3 text-base max-lg:h-11"
          />
          {sp.statut && <input type="hidden" name="statut" value={sp.statut} />}
          <input type="hidden" name="vue" value="liste" />
        </form>
        <FilterLink param="statut" value="stopped" label="À l'arrêt" current={sp.statut} extra={{ vue: "liste", q: sp.q }} />
        <FilterLink param="statut" value="scrapped" label="Réformés" current={sp.statut} extra={{ vue: "liste", q: sp.q }} />
        <div role="tablist" aria-label="Affichage" className="ml-auto flex rounded-md border border-border-strong bg-bg p-0.5">
          {[
            { v: "arbre", l: "Arborescence" },
            { v: "liste", l: "Liste" },
          ].map((o) => (
            <Link
              key={o.v}
              role="tab"
              aria-selected={(showList ? "liste" : "arbre") === o.v}
              href={`/equipements?vue=${o.v}`}
              className={cn(
                "flex h-8 items-center rounded-sm px-3 text-base font-medium max-lg:h-10",
                (showList ? "liste" : "arbre") === o.v ? "bg-accent-soft text-accent" : "text-muted hover:text-text",
              )}
            >
              {o.l}
            </Link>
          ))}
        </div>
      </div>

      {showList ? (
        <EquipmentTable
          rows={rows}
          empty={
            searching ? (
              <EmptyState icon={<Search />} title="Aucun équipement ne correspond" action={<Button asChild variant="secondary"><Link href="/equipements?vue=liste">Effacer la recherche</Link></Button>}>
                Vérifiez l&apos;orthographe du code ou essayez une partie du nom.
              </EmptyState>
            ) : (
              <EmptyState icon={<Plus />} title="Aucun équipement pour l'instant" action={canCreate && <Button asChild><Link href="/equipements/nouveau"><Plus /> Créer un équipement</Link></Button>}>
                Ajoutez vos machines une par une, ou importez-les depuis un fichier Excel.
              </EmptyState>
            )
          }
        />
      ) : (
        <Card>
          {tree.every((s) => !s.children?.length) ? (
            <EmptyState icon={<Plus />} title="Aucun équipement pour l'instant" action={canCreate && <><Button asChild variant="secondary"><Link href="/import?type=equipements"><FileSpreadsheet /> Importer un fichier Excel</Link></Button><Button asChild><Link href="/equipements/nouveau"><Plus /> Créer un équipement</Link></Button></>}>
              Créez vos équipements un par un ou importez votre liste existante ; ils se rangeront ici par site et par emplacement.
            </EmptyState>
          ) : (
            <Tree label="Arborescence du patrimoine" nodes={tree} defaultExpanded={tree.flatMap((s) => [s.id, ...(s.children ?? []).map((c) => c.id)])} />
          )}
        </Card>
      )}
    </div>
  );
}
