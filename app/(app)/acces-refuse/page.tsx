import Link from "next/link";
import { ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/display";

export const metadata = { title: "Accès réservé — Micromaint" };

export default function AccessDenied() {
  return (
    <Card>
      <EmptyState icon={<ShieldX />} title="Accès réservé" action={<Button asChild variant="secondary"><Link href="/">Retour à l&apos;accueil</Link></Button>}>
        Votre profil ne permet pas d&apos;ouvrir cette page. Si vous en avez besoin, demandez l&apos;accès à l&apos;administrateur de Micromaint.
      </EmptyState>
    </Card>
  );
}
