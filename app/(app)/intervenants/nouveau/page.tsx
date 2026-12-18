import { requirePermission } from "@/lib/auth";
import { sitesFor } from "@/lib/data/technicians";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { TechnicianForm } from "../technician-form";

export const metadata = { title: "Nouvel intervenant — Octopus" };

export default async function NewTechnicianPage() {
  const user = await requirePermission("technicians", "create");
  const sites = await sitesFor(user);
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Intervenants", href: "/intervenants" }, { label: "Nouvel intervenant" }]} />
      <PageHeader
        title="Nouvel intervenant"
        description="Pour un intervenant sans compte Octopus (intérimaire, prestataire régulier). Les comptes de profil Technicien sont créés dans le paramétrage."
      />
      <TechnicianForm
        id={null}
        sites={sites}
        initial={{ fullName: "", team: "", siteId: sites.length === 1 ? sites[0].id : "", capacityHours: "7", hourlyCost: "", active: true, hasAccount: false }}
      />
    </div>
  );
}
