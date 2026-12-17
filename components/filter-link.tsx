import Link from "next/link";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

/** Puce de filtre rapide : un lien qui ajoute ou retire un paramètre d'URL. */
export function FilterLink({
  param,
  value,
  label,
  current,
  extra = {},
  tone = "default",
}: {
  param: string;
  value: string;
  label: string;
  current?: string;
  extra?: Record<string, string | undefined>;
  tone?: "default" | "danger";
}) {
  const active = current === value;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(extra)) if (v) qs.set(k, v);
  if (!active) qs.set(param, value);
  return (
    <Link
      href={`?${qs.toString()}`}
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-pill border px-3 text-sm font-medium max-lg:h-10",
        active
          ? tone === "danger"
            ? "border-danger bg-danger-soft text-danger"
            : "border-accent bg-accent-soft text-accent"
          : "border-border-strong bg-bg text-text hover:bg-surface",
      )}
    >
      {label}
      {active && <X className="size-3.5" aria-label="retirer le filtre" />}
    </Link>
  );
}
