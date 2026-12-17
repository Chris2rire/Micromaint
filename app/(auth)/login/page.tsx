import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata = { title: "Connexion — Micromaint" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ suite?: string }> }) {
  const { suite } = await searchParams;
  if (await getUser()) redirect(safeNext(suite));
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2">
          <span aria-hidden className="flex size-9 items-center justify-center rounded-md bg-sidebar text-md font-bold text-sidebar-text">
            M
          </span>
          <span className="text-xl font-[650]">Micromaint</span>
        </div>
        <div className="rounded-lg border border-border bg-bg p-6 shadow-card">
          <h1 className="text-lg font-semibold">Connexion</h1>
          <p className="mb-5 mt-1 text-base text-muted">Gestion de la maintenance</p>
          <LoginForm next={safeNext(suite)} />
        </div>
        <p className="mt-4 text-center text-sm text-muted">Mot de passe oublié ? Contactez l&apos;administrateur de Micromaint.</p>
      </div>
    </main>
  );
}

function safeNext(s?: string) {
  return s && s.startsWith("/") && !s.startsWith("//") ? s : "/";
}
