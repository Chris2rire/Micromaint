import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Articles — Micromaint" };

export default async function Page() {
  await requirePermission("stock", "read");
  return <StubPage id="S18" title="Articles" description="Pièces détachées, stock par magasin et alertes de seuil." />;
}
