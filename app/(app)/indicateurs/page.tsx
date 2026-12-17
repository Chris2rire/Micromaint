import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Indicateurs — Micromaint" };

export default async function Page() {
  await requirePermission("analytics", "read");
  return <StubPage id="S27" title="Indicateurs" description="MTBF, MTTR, disponibilité, coûts et répartition de l'activité." />;
}
