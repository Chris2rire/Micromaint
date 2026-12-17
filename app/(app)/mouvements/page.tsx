import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Mouvements de stock — Micromaint" };

export default async function Page() {
  await requirePermission("stock", "read");
  return <StubPage id="S20" title="Mouvements de stock" description="Entrées, sorties, transferts et retours." />;
}
