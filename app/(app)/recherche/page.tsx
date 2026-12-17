import Link from "next/link";
import { SearchX } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { searchAll } from "@/lib/data/dashboard";
import { Card, EmptyState, PageHeader } from "@/components/ui/display";
import { StatusBadge } from "@/components/ui/badge";

export const metadata = { title: "Recherche — Micromaint" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const q = ((await searchParams).q ?? "").trim();
  const r = q.length >= 2 ? await searchAll(user, q) : { equipment: [], workOrders: [], requests: [] };
  const total = r.equipment.length + r.workOrders.length + r.requests.length;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={q ? `Résultats pour « ${q} »` : "Recherche"} description={q.length >= 2 ? `${total} résultat${total > 1 ? "s" : ""}` : "Saisissez au moins 2 caractères dans la barre de recherche."} />
      {q.length >= 2 && total === 0 && (
        <Card>
          <EmptyState icon={<SearchX />} title="Aucun résultat">Essayez un code d&apos;équipement (ex. : PMP-012), un numéro de BT ou un mot de la description.</EmptyState>
        </Card>
      )}
      {r.equipment.length > 0 && (
        <Card title={`Équipements (${r.equipment.length})`}>
          <ul className="divide-y divide-border">
            {r.equipment.map((e) => (
              <li key={e.id}><Link href={`/equipements/${e.id}`} className="block py-2 hover:text-accent"><span className="font-mono text-sm">{e.code}</span> {e.name}</Link></li>
            ))}
          </ul>
        </Card>
      )}
      {r.workOrders.length > 0 && (
        <Card title={`Bons de travail (${r.workOrders.length})`}>
          <ul className="divide-y divide-border">
            {r.workOrders.map((w) => (
              <li key={w.id}><Link href={`/bons/${w.id}`} className="flex items-center justify-between gap-2 py-2 hover:text-accent"><span><span className="font-mono text-sm">{w.number}</span> {w.title}</span><StatusBadge kind="work_order" status={w.status as "draft"} /></Link></li>
            ))}
          </ul>
        </Card>
      )}
      {r.requests.length > 0 && (
        <Card title={`Demandes (${r.requests.length})`}>
          <ul className="divide-y divide-border">
            {r.requests.map((d) => (
              <li key={d.id}><Link href={`/demandes/${d.id}`} className="flex items-center justify-between gap-2 py-2 hover:text-accent"><span className="min-w-0 truncate"><span className="font-mono text-sm">{d.number}</span> {d.description}</span><StatusBadge kind="work_request" status={d.status as "new"} /></Link></li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
