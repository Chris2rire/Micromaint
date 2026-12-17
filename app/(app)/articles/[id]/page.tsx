import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Fiche article — Micromaint" };

export default async function Page() {
  await requirePermission("stock", "read");
  return <StubPage id="S19" title="Fiche article" description="Stock, fournisseurs et mouvements d'un article." />;
}
