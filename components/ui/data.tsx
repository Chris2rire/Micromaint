"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronRight, Building2, Factory, MapPin, Cog, Layers, Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { Checkbox } from "./checkbox";
import { Skeleton } from "./display";

/* ---------------- DataTable (présentation ; TanStack Table se branchera dessus) ---------------- */

export type Column<R> = {
  key: string;
  header: string;
  align?: "left" | "right";
  mono?: boolean;
  sortable?: boolean;
  width?: string;
  render?: (row: R) => React.ReactNode;
};

export function DataTable<R extends { id: string; overdue?: boolean }>({
  columns,
  rows,
  loading,
  empty,
  selectable,
  dense,
  caption,
}: {
  columns: Column<R>[];
  rows: R[];
  loading?: boolean;
  empty?: React.ReactNode;
  selectable?: boolean;
  dense?: boolean;
  caption: string;
}) {
  const [sel, setSel] = React.useState<Set<string>>(new Set());
  const [sort, setSort] = React.useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const all = rows.length > 0 && sel.size === rows.length;
  const some = sel.size > 0 && !all;
  const rowH = dense ? "h-8" : "h-10 max-lg:h-11";

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-bg">
      {sel.size > 0 && (
        <div className="flex items-center gap-3 border-b border-border bg-accent-soft px-3 py-2 text-base">
          <span className="font-semibold text-accent tabular">{sel.size} sélectionné{sel.size > 1 ? "s" : ""}</span>
          <button className="font-medium text-accent hover:underline" onClick={() => setSel(new Set())}>
            Tout désélectionner
          </button>
        </div>
      )}
      <div className="relative overflow-x-auto">
        <table className="w-full border-collapse text-base">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-surface">
            <tr className="border-b border-border">
              {selectable && (
                <th scope="col" className="w-10 px-3">
                  <Checkbox
                    aria-label="Tout sélectionner"
                    checked={all ? true : some ? "indeterminate" : false}
                    onCheckedChange={() => setSel(all ? new Set() : new Set(rows.map((r) => r.id)))}
                  />
                </th>
              )}
              {columns.map((c) => {
                const active = sort?.key === c.key;
                const SortIcon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    style={{ width: c.width }}
                    aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn("h-9 whitespace-nowrap px-3 text-sm font-semibold text-muted", c.align === "right" ? "text-right" : "text-left")}
                  >
                    {c.sortable ? (
                      <button
                        className={cn("inline-flex items-center gap-1 rounded-xs hover:text-text", active && "text-text")}
                        onClick={() => setSort({ key: c.key, dir: active && sort.dir === "asc" ? "desc" : "asc" })}
                      >
                        {c.header}
                        <SortIcon className="size-3.5" aria-hidden />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading &&
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className={cn("border-b border-border last:border-0", rowH)}>
                  {selectable && <td className="px-3" />}
                  {columns.map((c) => (
                    <td key={c.key} className="px-3">
                      <Skeleton className="h-3.5 w-3/4" />
                    </td>
                  ))}
                </tr>
              ))}
            {!loading &&
              rows.map((r) => {
                const selected = sel.has(r.id);
                return (
                  <tr
                    key={r.id}
                    aria-selected={selectable ? selected : undefined}
                    className={cn(
                      "border-b border-border last:border-0 hover:bg-surface",
                      rowH,
                      selected && "bg-accent-soft hover:bg-accent-soft",
                      r.overdue && "shadow-[inset_3px_0_0_var(--mm-danger)]",
                    )}
                  >
                    {selectable && (
                      <td className="px-3">
                        <Checkbox
                          aria-label={`Sélectionner ${r.id}`}
                          checked={selected}
                          onCheckedChange={() => {
                            const n = new Set(sel);
                            if (n.has(r.id)) n.delete(r.id);
                            else n.add(r.id);
                            setSel(n);
                          }}
                        />
                      </td>
                    )}
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={cn("whitespace-nowrap px-3", c.align === "right" && "text-right tabular", c.mono && "font-mono text-sm")}
                      >
                        {c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? "—")}
                      </td>
                    ))}
                  </tr>
                );
              })}
          </tbody>
        </table>
        {!loading && rows.length === 0 && empty}
      </div>
    </div>
  );
}

/* ---------------- Tree (arborescence du patrimoine) ---------------- */

export type TreeNode = { id: string; label: string; code?: string; kind: "site" | "building" | "floor" | "zone" | "line" | "other" | "equipment"; href?: string; children?: TreeNode[]; stopped?: boolean };
const kindIcon = { site: Factory, building: Building2, floor: Building2, zone: MapPin, line: Layers, other: MapPin, equipment: Cog };

export function Tree({ nodes, label, defaultExpanded = [] }: { nodes: TreeNode[]; label: string; defaultExpanded?: string[] }) {
  const [open, setOpen] = React.useState<Set<string>>(new Set(defaultExpanded));
  const [selected, setSelected] = React.useState<string | null>(null);
  const router = useRouter();
  const choose = (n: TreeNode) => {
    setSelected(n.id);
    if (n.href) router.push(n.href);
  };
  const toggle = (id: string) => {
    const n = new Set(open);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setOpen(n);
  };
  const render = (list: TreeNode[], level: number): React.ReactNode =>
    list.map((n) => {
      const Icon = kindIcon[n.kind];
      const has = !!n.children?.length;
      const isOpen = open.has(n.id);
      return (
        <li key={n.id} role="treeitem" aria-expanded={has ? isOpen : undefined} aria-selected={selected === n.id} aria-level={level + 1}>
          <div
            data-tree-row
            tabIndex={0}
            onClick={() => (n.href ? choose(n) : n.children?.length ? toggle(n.id) : setSelected(n.id))}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" && has && !isOpen) toggle(n.id);
              if (e.key === "ArrowLeft" && has && isOpen) toggle(n.id);
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                if (n.href) choose(n);
                else if (has) toggle(n.id);
              }
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const all = Array.from(e.currentTarget.closest("[role=tree]")!.querySelectorAll<HTMLElement>("[data-tree-row]"));
                const i = all.indexOf(e.currentTarget);
                all[e.key === "ArrowDown" ? Math.min(i + 1, all.length - 1) : Math.max(i - 1, 0)]?.focus();
              }
            }}
            style={{ paddingLeft: 8 + level * 16 }}
            className={cn(
              "flex h-8 cursor-pointer items-center gap-1.5 rounded-sm pr-2 text-base hover:bg-surface max-lg:h-11",
              selected === n.id && "bg-accent-soft font-medium text-accent hover:bg-accent-soft",
            )}
          >
            {has ? (
              <button
                tabIndex={-1}
                aria-hidden
                onClick={(e) => {
                  e.stopPropagation();
                  toggle(n.id);
                }}
                className="flex size-5 items-center justify-center rounded-xs text-muted hover:bg-surface-sunken"
              >
                {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
              </button>
            ) : (
              <span className="size-5" />
            )}
            <Icon className={cn("size-4 shrink-0", selected === n.id ? "text-accent" : "text-muted")} aria-hidden />
            {n.code && <span className="shrink-0 whitespace-nowrap font-mono text-sm text-muted">{n.code}</span>}
            <span className="truncate">{n.label}</span>
            {n.stopped && <span className="ml-auto shrink-0 whitespace-nowrap rounded-pill bg-danger-soft px-1.5 text-xs font-medium text-danger">À l&apos;arrêt</span>}
          </div>
          {has && isOpen && <ul role="group">{render(n.children!, level + 1)}</ul>}
        </li>
      );
    });
  return (
    <ul role="tree" aria-label={label} className="flex flex-col">
      {render(nodes, 0)}
    </ul>
  );
}

/* ---------------- Stepper ---------------- */

export function Stepper({ steps, current, errorAt }: { steps: string[]; current: number; errorAt?: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-2">
      {steps.map((s, i) => {
        const state = errorAt === i ? "error" : i < current ? "done" : i === current ? "active" : "todo";
        return (
          <li key={s} aria-current={state === "active" ? "step" : undefined} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden className={cn("h-px w-6", i <= current ? "bg-accent" : "bg-border-strong")} />}
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-pill text-sm font-semibold tabular",
                state === "done" && "bg-success text-white",
                state === "active" && "bg-accent text-on-accent",
                state === "todo" && "bg-neutral-soft text-neutral",
                state === "error" && "bg-danger text-on-danger",
              )}
            >
              {state === "done" ? <Check className="size-4" strokeWidth={3} aria-label="terminée" /> : i + 1}
            </span>
            <span className={cn("text-base", state === "active" ? "font-semibold" : "text-muted", state === "error" && "text-danger")}>{s}</span>
          </li>
        );
      })}
    </ol>
  );
}
