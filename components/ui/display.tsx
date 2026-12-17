import * as React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronRight, Info, TrendingDown, TrendingUp, X } from "lucide-react";
import { cn } from "@/lib/cn";

/* ---------------- Alert ---------------- */

const alertTones = {
  info: { cls: "border-info/30 bg-info-soft", icon: Info, text: "text-info" },
  success: { cls: "border-success/30 bg-success-soft", icon: CheckCircle2, text: "text-success" },
  warning: { cls: "border-warning/30 bg-warning-soft", icon: AlertTriangle, text: "text-warning" },
  danger: { cls: "border-danger/30 bg-danger-soft", icon: AlertCircle, text: "text-danger" },
} as const;

export function Alert({
  tone = "info",
  title,
  children,
  action,
  onClose,
}: {
  tone?: keyof typeof alertTones;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  onClose?: () => void;
}) {
  const t = alertTones[tone];
  const Icon = t.icon;
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex gap-3 rounded-md border p-3", t.cls)}>
      <Icon className={cn("mt-0.5 size-5 shrink-0", t.text)} aria-hidden />
      <div className="flex-1 text-text">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-0.5 text-base">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
      {onClose && (
        <button onClick={onClose} aria-label="Fermer" className="h-fit rounded-sm p-0.5 text-muted hover:bg-bg/60">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

/* ---------------- Card / KPI ---------------- */

export function Card({
  title,
  actions,
  className,
  children,
}: {
  title?: string;
  actions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("min-w-0 rounded-lg border border-border bg-bg shadow-card", className)}>
      {(title || actions) && (
        <header className="flex min-h-12 items-center justify-between gap-2 border-b border-border px-4 py-2">
          {title && <h3 className="text-lg font-semibold">{title}</h3>}
          {actions}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function KpiCard({
  label,
  value,
  unit,
  delta,
  goodWhen = "up",
  period,
  loading,
  insufficient,
}: {
  label: string;
  value?: string;
  unit?: string;
  delta?: number; // en %
  goodWhen?: "up" | "down";
  period?: string;
  loading?: boolean;
  insufficient?: boolean;
}) {
  const good = delta === undefined ? undefined : goodWhen === "up" ? delta >= 0 : delta <= 0;
  const Trend = delta !== undefined && delta < 0 ? TrendingDown : TrendingUp;
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-bg p-4 shadow-card">
      <p className="text-sm font-medium text-muted">{label}</p>
      {loading ? (
        <Skeleton className="my-1 h-8 w-24" />
      ) : insufficient ? (
        <>
          <p className="text-kpi font-bold text-disabled">—</p>
          <p className="text-sm text-muted">Pas assez de données sur la période</p>
        </>
      ) : (
        <p className="tabular text-kpi font-bold">
          {value}
          {unit && <span className="ml-1 text-lg font-semibold text-muted">{unit}</span>}
        </p>
      )}
      {!loading && !insufficient && (delta !== undefined || period) && (
        <p className="flex items-center gap-1.5 text-sm text-muted">
          {delta !== undefined && (
            <span className={cn("inline-flex items-center gap-1 font-semibold tabular", good ? "text-success" : "text-danger")}>
              <Trend className="size-4" aria-hidden />
              {delta > 0 ? "+" : ""}
              {delta} %<span className="sr-only">{good ? " (amélioration)" : " (dégradation)"}</span>
            </span>
          )}
          {period}
        </p>
      )}
    </div>
  );
}

/* ---------------- Skeleton / EmptyState ---------------- */

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("rounded-sm bg-surface-sunken animate-[mm-pulse_1.6s_ease-in-out_infinite]", className)} />;
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <div className="mb-1 text-muted [&_svg]:size-8" aria-hidden>
        {icon}
      </div>
      <p className="text-lg font-semibold">{title}</p>
      {children && <p className="max-w-md text-base text-muted">{children}</p>}
      {action && <div className="mt-3 flex gap-2">{action}</div>}
    </div>
  );
}

/* ---------------- Meter ---------------- */

export function Meter({ value, max, label, kind = "load" }: { value: number; max: number; label: string; kind?: "load" | "stock" }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  const color =
    kind === "load"
      ? pct > 100 ? "bg-danger" : pct >= 80 ? "bg-warning-strong" : "bg-success"
      : value === 0 ? "bg-danger" : value <= max ? "bg-warning-strong" : "bg-success";
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-sm">
        <span className="text-muted">{label}</span>
        <span className="tabular font-medium">{kind === "load" ? `${pct} %` : `${value} / seuil ${max}`}</span>
      </div>
      <div role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={kind === "load" ? max : Math.max(max * 2, value)} className="h-1.5 overflow-hidden rounded-pill bg-surface-sunken">
        <div className={cn("h-full rounded-pill", color)} style={{ width: `${Math.min(kind === "load" ? pct : (value / Math.max(max * 2, 1)) * 100, 100)}%` }} />
      </div>
    </div>
  );
}

/* ---------------- Breadcrumb / PageHeader ---------------- */

export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Fil d'Ariane">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-3.5" aria-hidden />}
            {it.href && i < items.length - 1 ? (
              <a href={it.href} className="rounded-xs hover:text-text hover:underline">
                {it.label}
              </a>
            ) : (
              <span aria-current={i === items.length - 1 ? "page" : undefined} className={i === items.length - 1 ? "text-text" : undefined}>
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-[650]">{title}</h1>
        {description && <p className="mt-1 text-base text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function DescriptionList({ items, cols = 3 }: { items: { label: string; value?: React.ReactNode }[]; cols?: 2 | 3 | 4 }) {
  const c = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" }[cols];
  return (
    <dl className={cn("grid grid-cols-1 gap-x-6 gap-y-4", c)}>
      {items.map((it) => (
        <div key={it.label}>
          <dt className="text-sm text-muted">{it.label}</dt>
          <dd className="mt-0.5 text-base">{it.value ?? <span className="text-disabled">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
