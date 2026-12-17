import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Nouveau plan préventif — Micromaint" };

export default async function Page() {
  await requirePermission("preventive", "read");
  return <StubPage id="S14" title="Nouveau plan préventif" description="Assistant en 5 étapes : équipement, déclenchement, périodicité, gamme, ressources." />;
}
