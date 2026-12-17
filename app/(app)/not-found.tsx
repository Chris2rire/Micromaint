import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/display";

export default function NotFound() {
  return (
    <Card>
      <EmptyState icon={<FileQuestion />} title="Page introuvable" action={<Button asChild variant="secondary"><Link href="/">Retour à l&apos;accueil</Link></Button>}>
        Cet élément n&apos;existe pas, a été supprimé, ou appartient à un site auquel vous n&apos;avez pas accès.
      </EmptyState>
    </Card>
  );
}
