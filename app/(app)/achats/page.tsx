import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Achats — Micromaint" };

export default async function Page() {
  await requirePermission("purchasing", "read");
  return <StubPage id="S24" title="Achats" description="Demandes d'achat, commandes et réceptions." />;
}
