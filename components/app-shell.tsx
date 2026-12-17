"use client";

import * as React from "react";
import {
  BarChart3, Boxes, CalendarDays, ClipboardList, Factory, Inbox, LayoutDashboard, Menu as MenuIcon,
  Package, Plus, Search, Settings, ShoppingCart, Users, Wrench, Gauge, Bell, ChevronsLeft, ChevronsRight,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { Button, IconButton } from "./ui/button";

type NavItem = { label: string; icon: React.ElementType; href: string; count?: number };
const nav: { group: string; items: NavItem[] }[] = [
  { group: "", items: [{ label: "Accueil", icon: LayoutDashboard, href: "/" }] },
  { group: "Interventions", items: [
    { label: "Demandes", icon: Inbox, href: "/demandes", count: 4 },
    { label: "Bons de travail", icon: ClipboardList, href: "/bons" },
    { label: "Planning", icon: CalendarDays, href: "/planning" },
  ] },
  { group: "Patrimoine", items: [{ label: "Équipements", icon: Factory, href: "/equipements" }] },
  { group: "Préventif", items: [
    { label: "Plans préventifs", icon: Wrench, href: "/preventif" },
    { label: "Relevés", icon: Gauge, href: "/releves" },
  ] },
  { group: "Stock et achats", items: [
    { label: "Articles", icon: Package, href: "/articles" },
    { label: "Mouvements", icon: Boxes, href: "/mouvements" },
    { label: "Achats", icon: ShoppingCart, href: "/achats" },
  ] },
  { group: "Pilotage", items: [
    { label: "Indicateurs", icon: BarChart3, href: "/indicateurs" },
    { label: "Intervenants", icon: Users, href: "/intervenants" },
    { label: "Paramétrage", icon: Settings, href: "/parametres" },
  ] },
];

function Sidebar({ current, collapsed, onToggle }: { current: string; collapsed: boolean; onToggle: () => void }) {
  return (
    <div className={cn("flex h-full flex-col bg-sidebar text-sidebar-text", collapsed ? "w-16" : "w-60")}>
      <div className="flex h-14 items-center gap-2 border-b border-white/10 px-4">
        {/* Emplacement du logo : sera créé par /replica-brand */}
        <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-sm border border-dashed border-sidebar-muted text-xs text-sidebar-muted">
          M
        </span>
        {!collapsed && <span className="text-md font-semibold tracking-tight">Micromaint</span>}
      </div>
      <nav aria-label="Navigation principale" className="flex-1 overflow-y-auto px-2 py-3">
        {nav.map((g) => (
          <div key={g.group || "home"} className="mb-3">
            {g.group && !collapsed && <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-sidebar-muted">{g.group}</p>}
            <ul className="flex flex-col gap-0.5">
              {g.items.map((it) => {
                const active = it.href === current;
                const Icon = it.icon;
                return (
                  <li key={it.href}>
                    <a
                      href="#"
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? it.label : undefined}
                      className={cn(
                        "relative flex h-10 items-center gap-3 rounded-md px-3 text-base max-lg:h-11",
                        active ? "bg-sidebar-active font-semibold" : "hover:bg-sidebar-hover",
                        collapsed && "justify-center px-0",
                      )}
                    >
                      {active && <span aria-hidden className="absolute inset-y-1.5 left-0 w-[3px] rounded-pill bg-warning-strong" />}
                      <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
                      {!collapsed && <span className="flex-1 truncate">{it.label}</span>}
                      {it.count !== undefined && !collapsed && (
                        <span className="rounded-pill bg-warning-strong px-1.5 text-xs font-semibold text-[var(--mm-sidebar-bg)] tabular">
                          {it.count}
                          <span className="sr-only"> à traiter</span>
                        </span>
                      )}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <button
        onClick={onToggle}
        className="flex h-10 items-center gap-2 border-t border-white/10 px-4 text-sm text-sidebar-muted hover:text-sidebar-text max-lg:hidden"
        aria-label={collapsed ? "Déplier le menu" : "Réduire le menu"}
      >
        {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Réduire</>}
      </button>
    </div>
  );
}

export function AppShell({ current = "/", children }: { current?: string; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [drawer, setDrawer] = React.useState(false);
  return (
    <div className="flex min-h-screen bg-surface">
      <aside className="sticky top-0 hidden h-screen shrink-0 lg:block">
        <Sidebar current={current} collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-[var(--mm-z-drawer)] lg:hidden" role="dialog" aria-modal aria-label="Menu">
          <div className="absolute inset-0 bg-overlay/50" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0">
            <Sidebar current={current} collapsed={false} onToggle={() => {}} />
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-[var(--mm-z-header)] flex h-14 items-center gap-2 border-b border-border bg-bg px-4">
          <IconButton className="lg:hidden" label="Ouvrir le menu" icon={<MenuIcon />} onClick={() => setDrawer(true)} />
          <button className="flex h-9 w-full max-w-md items-center gap-2 rounded-md border border-border bg-surface px-3 text-left text-base text-muted hover:border-border-strong max-lg:h-11">
            <Search className="size-4" aria-hidden />
            <span className="flex-1">Rechercher un équipement, un BT, un article…</span>
            <kbd className="rounded-xs border border-border bg-bg px-1.5 font-mono text-xs max-md:hidden">Ctrl K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-1">
            <Button size="md" className="max-sm:hidden">
              <Plus /> Nouvelle demande
            </Button>
            <IconButton label="Notifications (3 nouvelles)" icon={<Bell />} />
            <span aria-label="Utilisateur : Claire Martin" className="ml-1 flex size-8 items-center justify-center rounded-pill bg-accent-soft text-sm font-semibold text-accent">
              CM
            </span>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[var(--mm-layout-content-max)] flex-1 p-6 max-md:p-4">{children}</main>
      </div>
    </div>
  );
}
