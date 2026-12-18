import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Fournisseurs et contrats — Octopus" };

export default async function Page() {
  await requirePermission("purchasing", "read");
  return <StubPage id="S25" title="Fournisseurs et contrats" description="Fournisseurs, sous-traitants et contrats liés aux équipements." />;
}
