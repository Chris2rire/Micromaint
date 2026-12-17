import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Planning — Micromaint" };

export default async function Page() {
  await requirePermission("planning", "read");
  return <StubPage id="S12" title="Planning" description="Répartition des bons de travail par intervenant et par jour." />;
}
