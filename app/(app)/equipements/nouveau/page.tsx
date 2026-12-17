import { requirePermission } from "@/lib/auth";
import { equipmentFormRefs } from "@/lib/data/equipment";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { EquipmentForm } from "../equipment-form";

export const metadata = { title: "Nouvel équipement — Micromaint" };

export default async function NewEquipmentPage() {
  const user = await requirePermission("equipment", "create");
  const refs = await equipmentFormRefs(user);
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Équipements", href: "/equipements" }, { label: "Nouvel équipement" }]} />
      <PageHeader title="Nouvel équipement" />
      <EquipmentForm refs={refs} initial={{ siteId: refs.sites[0]?.id ?? "", criticality: "2", status: "active" }} />
    </div>
  );
}
