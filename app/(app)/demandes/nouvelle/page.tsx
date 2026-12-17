import { requirePermission } from "@/lib/auth";
import { requestFormRefs } from "@/lib/data/requests";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { RequestForm } from "./request-form";

export const metadata = { title: "Nouvelle demande — Micromaint" };

export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ equipement?: string }> }) {
  const user = await requirePermission("work_requests", "create");
  const { equipement } = await searchParams;
  const equipment = await requestFormRefs(user);
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Demandes", href: "/demandes" }, { label: "Nouvelle demande" }]} />
      <PageHeader title="Signaler un problème" description="Votre demande sera examinée par le service maintenance. Vous pourrez suivre son avancement." />
      <RequestForm equipment={equipment} defaultEquipment={equipment.some((e) => e.id === equipement) ? equipement : undefined} />
    </div>
  );
}
