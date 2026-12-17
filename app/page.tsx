import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-3 p-6">
      <h1 className="text-2xl font-bold">Micromaint</h1>
      <p className="text-muted">
        Les écrans arrivent avec l&apos;étape de construction. Le système de design est visible sur la page de démonstration.
      </p>
      <Link href="/design" className="font-semibold text-accent underline-offset-4 hover:underline">
        Voir le système de design →
      </Link>
    </main>
  );
}
