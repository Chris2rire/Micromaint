import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Arbre de défaillances — Micromaint" };

export default async function Page() {
  await requirePermission("admin", "read");
  return <StubPage id="S17" title="Arbre de défaillances" description="Symptômes, causes et remèdes par famille d'équipement." />;
}
