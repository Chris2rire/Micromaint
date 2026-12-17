import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { equipmentFormRefs, getEquipment } from "@/lib/data/equipment";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { EquipmentForm } from "../../equipment-form";

export const metadata = { title: "Modifier l'équipement — Micromaint" };

export default async function EditEquipmentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("equipment", "update");
  const { id } = await params;
  const [e, refs] = await Promise.all([getEquipment(user, id), equipmentFormRefs(user)]);
  if (!e) notFound();
  const iso = (d: Date | null) => (d ? new Date(d).toISOString().slice(0, 10) : "");
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Équipements", href: "/equipements" }, { label: e.code, href: `/equipements/${e.id}` }, { label: "Modifier" }]} />
      <PageHeader title={`Modifier ${e.code}`} />
      <EquipmentForm
        id={e.id}
        refs={refs}
        initial={{
          siteId: e.siteId, code: e.code, name: e.name, locationId: e.locationId ?? "", familyId: e.familyId ?? "",
          parentId: e.parentId ?? "", criticality: String(e.criticality), status: e.status, manufacturer: e.manufacturer ?? "",
          model: e.model ?? "", serialNumber: e.serialNumber ?? "", commissionedOn: iso(e.commissionedOn),
          purchaseValue: e.purchaseValueCents != null ? (e.purchaseValueCents / 100).toFixed(2).replace(".", ",") : "",
          notes: e.notes ?? "",
        }}
      />
    </div>
  );
}
