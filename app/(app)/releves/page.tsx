import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Relevés — Micromaint" };

export default async function Page() {
  await requirePermission("meters", "read");
  return <StubPage id="S16" title="Relevés" description="Saisie des relevés de compteurs et de mesures." />;
}
