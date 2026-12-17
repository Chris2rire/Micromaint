import { StubPage } from "@/components/stub-page";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Plans préventifs — Micromaint" };

export default async function Page() {
  await requirePermission("preventive", "read");
  return <StubPage id="S13" title="Plans préventifs" description="Plans de maintenance préventive, prochaines échéances et retards." />;
}
