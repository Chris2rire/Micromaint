import { requirePermission } from "@/lib/auth";
import { requestFormRefs } from "@/lib/data/requests";
import { techniciansFor } from "@/lib/data/workorders";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { NewWorkOrderForm } from "../work-order-form";

export const metadata = { title: "Nouveau bon de travail — Micromaint" };

export default async function NewWorkOrderPage({ searchParams }: { searchParams: Promise<{ equipement?: string }> }) {
  const user = await requirePermission("work_orders", "create");
  const { equipement } = await searchParams;
  const [equipment, techs] = await Promise.all([requestFormRefs(user), techniciansFor(user)]);
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Bons de travail", href: "/bons" }, { label: "Nouveau" }]} />
      <PageHeader title="Nouveau bon de travail" description="Pour un travail décidé par la maintenance, sans demande préalable." />
      <NewWorkOrderForm equipment={equipment} technicians={techs.map((t) => ({ value: t.id, label: t.fullName }))} defaultEquipment={equipement} />
    </div>
  );
}
