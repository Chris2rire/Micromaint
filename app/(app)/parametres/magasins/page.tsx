import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Magasins — Micromaint" };

export default async function Page() {
  await requirePermission("admin", "read");
  return <StubPage id="S22" title="Magasins" description="Magasins et emplacements de stockage." />;
}
