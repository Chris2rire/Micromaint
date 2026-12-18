import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { getTechnician, sitesFor } from "@/lib/data/technicians";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { TechnicianForm } from "../../technician-form";

export const metadata = { title: "Modifier l'intervenant — Octopus" };

const dec = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

export default async function EditTechnicianPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("technicians", "update");
  const { id } = await params;
  const [t, sites] = await Promise.all([getTechnician(user, id), sitesFor(user)]);
  if (!t) notFound();
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Intervenants", href: "/intervenants" }, { label: t.fullName, href: `/intervenants/${t.id}` }, { label: "Modifier" }]} />
      <PageHeader title={`Modifier ${t.fullName}`} />
      <TechnicianForm
        id={t.id}
        sites={sites}
        initial={{
          fullName: t.fullName, team: t.team ?? "", siteId: t.siteId, capacityHours: dec(t.capacityMinutes / 60),
          hourlyCost: t.hourlyCostCents ? dec(t.hourlyCostCents / 100) : "", active: t.active, hasAccount: !!t.login,
        }}
      />
    </div>
  );
}
