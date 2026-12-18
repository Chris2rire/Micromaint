import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Inventaires — Octopus" };

export default async function Page() {
  await requirePermission("stock", "read");
  return <StubPage id="S21" title="Inventaires" description="Comptage du stock et validation des écarts." />;
}
