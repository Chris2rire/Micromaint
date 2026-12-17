"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/display";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <Card>
      <EmptyState icon={<AlertTriangle />} title="Une erreur est survenue" action={<Button variant="secondary" onClick={reset}>Réessayer</Button>}>
        L&apos;opération n&apos;a pas abouti. Si le problème continue, vérifiez la connexion au serveur ou prévenez l&apos;administrateur.
      </EmptyState>
    </Card>
  );
}
