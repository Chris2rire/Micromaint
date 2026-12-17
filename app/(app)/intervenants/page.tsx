import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Intervenants — Micromaint" };

export default async function Page() {
  await requirePermission("technicians", "read");
  return <StubPage id="S26" title="Intervenants" description="Techniciens, compétences, habilitations et absences." />;
}
