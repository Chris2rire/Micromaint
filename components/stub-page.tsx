import { Construction } from "lucide-react";
import { Card, EmptyState, PageHeader } from "./ui/display";

/** Écran prévu dans la recon mais pas encore construit. */
export function StubPage({ id, title, description }: { id: string; title: string; description: string }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title} description={description} />
      <Card>
        <EmptyState icon={<Construction />} title="Écran en cours de construction">
          Cet écran ({id}) fait partie de la suite du plan de construction d&apos;Octopus.
        </EmptyState>
      </Card>
    </div>
  );
}
