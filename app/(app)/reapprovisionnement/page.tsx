import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Réapprovisionnement — Micromaint" };

export default async function Page() {
  await requirePermission("stock", "read");
  return <StubPage id="S23" title="Réapprovisionnement" description="Articles sous le seuil et propositions de demandes d'achat." />;
}
