import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Gammes opératoires — Micromaint" };

export default async function Page() {
  await requirePermission("preventive", "read");
  return <StubPage id="S15" title="Gammes opératoires" description="Modèles d'opérations réutilisables pour le préventif et les bons de travail." />;
}
