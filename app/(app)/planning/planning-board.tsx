"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarClock, CalendarX2, CheckCircle2, GripVertical, Inbox, PackageX, UserX } from "lucide-react";
import { cn } from "@/lib/cn";
import { fmtDate, fmtMinutes, woTypeLabel } from "@/lib/format";
import type { PlanningAbsence, PlanningItem, PlanningTech } from "@/lib/data/planning";
import { Button, IconButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/overlays";
import { Field, Input, NativeSelect } from "@/components/ui/field";
import { Alert } from "@/components/ui/display";
import { useToast } from "@/components/ui/toast";
import { assignAction, unscheduleAction } from "./actions";

type Props = {
  days: string[];
  today: string;
  technicians: PlanningTech[];
  absences: PlanningAbsence[];
  scheduled: PlanningItem[];
  backlog: PlanningItem[];
  canEdit: boolean;
  linkTechnicians?: boolean;
};

type Move = { id: string; technicianId: string | null; day: string | null };

const dayHead = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const dayLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const at = (d: string) => new Date(`${d}T12:00:00Z`);
/** Durée courte pour les cartes : « 45 min », « 1h30 », « 6h ». */
const short = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}`);
const movable = (s: PlanningItem["status"]) => s === "draft" || s === "planned" || s === "waiting_parts";

const priorityBar: Record<number, string> = {
  1: "border-l-danger",
  2: "border-l-warning-strong",
  3: "border-l-accent",
  4: "border-l-border-strong",
};

export function PlanningBoard({ days, today, technicians, absences, scheduled, backlog, canEdit, linkTechnicians }: Props) {
  const toast = useToast();
  const [, startTransition] = React.useTransition();
  const [dragId, setDragId] = React.useState<string | null>(null);
  const [over, setOver] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState<PlanningItem | null>(null);
  const [pending, setPending] = React.useState<Set<string>>(new Set());

  // Déplacement affiché tout de suite, avant la réponse du serveur.
  const all = React.useMemo(() => [...scheduled, ...backlog], [scheduled, backlog]);
  const [optimistic, applyMove] = React.useOptimistic(all, (items: PlanningItem[], m: Move) =>
    items.map((it) =>
      it.id === m.id
        ? { ...it, technicianId: m.technicianId ?? it.technicianId, day: m.day, technician: technicians.find((t) => t.id === m.technicianId)?.fullName ?? it.technician }
        : it,
    ),
  );
  const visibleDays = new Set(days);

  // Sur un écran étroit, la grille s'ouvre sur la colonne du jour.
  const scroller = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const el = scroller.current;
    const th = el?.querySelector<HTMLElement>('th[aria-current="date"]');
    if (el && th && el.scrollWidth > el.clientWidth) el.scrollLeft = Math.max(0, th.offsetLeft - 120);
  }, []);
  const placed = optimistic.filter((it) => it.technicianId && it.day && visibleDays.has(it.day));
  const toPlan = optimistic.filter((it) => movable(it.status) && (!it.technicianId || !it.day));
  const byId = (id: string) => optimistic.find((it) => it.id === id);

  const cell = (techId: string, day: string) => placed.filter((it) => it.technicianId === techId && it.day === day);
  const absenceOn = (techId: string, day: string) =>
    absences.find((a) => a.technicianId === techId && a.startsOn <= day && a.endsOn >= day);

  const markPending = (id: string, on: boolean) =>
    setPending((cur) => {
      const n = new Set(cur);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  const assign = (item: PlanningItem, technicianId: string, day: string, extra: { time?: string; plannedMinutes?: number } = {}) =>
    new Promise<string | null>((resolve) => {
      markPending(item.id, true);
      startTransition(async () => {
        applyMove({ id: item.id, technicianId, day });
        const r = await assignAction({ workOrderId: item.id, technicianId, day, ...extra });
        markPending(item.id, false);
        if ("error" in r) {
          toast({ kind: "error", title: "Déplacement impossible", description: r.error });
          resolve(r.error);
          return;
        }
        const who = technicians.find((t) => t.id === technicianId)?.fullName ?? "";
        if (r.warnings.length) {
          toast({ kind: "info", title: `${item.number} planifié avec une alerte`, description: r.warnings.join(" ") });
        } else {
          toast({ kind: "success", title: `${item.number} planifié`, description: `${who}, ${dayLong.format(at(day))}.` });
        }
        resolve(null);
      });
    });

  const unschedule = (item: PlanningItem) =>
    new Promise<string | null>((resolve) => {
      markPending(item.id, true);
      startTransition(async () => {
        applyMove({ id: item.id, technicianId: item.technicianId, day: null });
        const r = await unscheduleAction(item.id);
        markPending(item.id, false);
        if ("error" in r) {
          toast({ kind: "error", title: "Action impossible", description: r.error });
          resolve(r.error);
        } else {
          toast({ kind: "success", title: `${item.number} remis à planifier` });
          resolve(null);
        }
      });
    });

  /* ---------- glisser-déposer ---------- */
  const dragProps = (item: PlanningItem) =>
    canEdit && movable(item.status)
      ? {
          draggable: true,
          onDragStart: (e: React.DragEvent) => {
            e.dataTransfer.setData("application/x-octopus-wo", item.id);
            e.dataTransfer.effectAllowed = "move";
            setDragId(item.id);
          },
          onDragEnd: () => {
            setDragId(null);
            setOver(null);
          },
        }
      : {};

  const dropProps = (key: string, onDrop: (item: PlanningItem) => void) =>
    canEdit
      ? {
          onDragOver: (e: React.DragEvent) => {
            if (!dragId) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            if (over !== key) setOver(key);
          },
          onDragLeave: (e: React.DragEvent) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === key ? null : o));
          },
          onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            const id = e.dataTransfer.getData("application/x-octopus-wo") || dragId;
            setOver(null);
            setDragId(null);
            const item = id ? byId(id) : undefined;
            if (item) onDrop(item);
          },
        }
      : {};

  /* ---------- rendu ---------- */
  const chip = (item: PlanningItem, where: "grid" | "backlog") => {
    const done = item.status === "done" || item.status === "closed";
    const canMove = canEdit && movable(item.status);
    const grid = where === "grid";
    const duration = item.plannedMinutes ? (grid ? short(item.plannedMinutes) : fmtMinutes(item.plannedMinutes)) : "durée ?";
    return (
      <li
        key={item.id}
        {...dragProps(item)}
        title={`${item.number} · ${item.title}${item.equipmentName ? ` · ${item.equipmentName}` : ""}`}
        className={cn(
          "group relative rounded-sm border border-border border-l-4 bg-bg text-sm shadow-card",
          grid ? "px-1.5 py-1 max-lg:pr-8" : "flex gap-1.5 p-2",
          priorityBar[item.priority],
          canMove && "cursor-grab active:cursor-grabbing",
          dragId === item.id && "opacity-40",
          pending.has(item.id) && "animate-pulse",
          done && "bg-surface text-muted shadow-none",
        )}
      >
        {!grid && canMove && <GripVertical aria-hidden className="mt-0.5 size-4 shrink-0 text-disabled max-lg:hidden" />}
        <div className="min-w-0 flex-1">
          {grid ? (
            <div className="flex items-center justify-between gap-1 text-xs tabular text-muted">
              <span className="font-semibold text-text">{item.time}</span>
              <span className="flex items-center gap-1 whitespace-nowrap">
                {done && <CheckCircle2 aria-label="Terminé" className="size-3.5 text-success" />}
                {item.status === "waiting_parts" && <PackageX aria-label="En attente de pièces" className="size-3.5 text-warning" />}
                {duration}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <span className="tabular">{item.number}</span>
              {item.status === "waiting_parts" && <Badge tone="warning" className="px-1.5 py-0 text-xs">Attente pièces</Badge>}
            </div>
          )}
          <Link
            href={`/bons/${item.id}`}
            draggable={false}
            className={cn(
              "line-clamp-2 font-medium text-text hover:underline",
              grid ? "mt-0.5 text-xs leading-snug" : "mt-0.5",
              done && "text-muted",
            )}
          >
            <span className="sr-only">{item.number}, priorité P{item.priority} : </span>
            {item.title}
          </Link>
          {grid ? (
            item.equipmentCode && <div className="mt-0.5 truncate text-xs text-muted">{item.equipmentCode}</div>
          ) : (
            <>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                {item.equipmentCode && <span className="truncate">{item.equipmentCode}</span>}
                <span className="tabular">{duration}</span>
                <span>{woTypeLabel[item.woType]}</span>
              </div>
              {(item.dueAt || item.technician) && (
                <div className={cn("mt-1 text-xs", item.overdue ? "font-medium text-danger" : "text-muted")}>
                  {item.dueAt && <>{item.overdue ? "En retard, échéance " : "Échéance "}{fmtDate(item.dueAt)}</>}
                  {item.dueAt && item.technician && " · "}
                  {item.technician}
                </div>
              )}
            </>
          )}
        </div>
        {canMove && (
          <IconButton
            label={`Planifier ${item.number}`}
            icon={<CalendarClock />}
            size="sm"
            onClick={() => setEditing(item)}
            className={cn(
              "shrink-0",
              grid
                ? "absolute right-0.5 top-0.5 bg-bg shadow-card lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100"
                : "-mr-1 -mt-1",
            )}
          />
        )}
      </li>
    );
  };

  const weekLoad = (t: PlanningTech) => placed.filter((it) => it.technicianId === t.id).reduce((s, it) => s + it.plannedMinutes, 0);

  return (
    <div className="flex gap-4 max-xl:flex-col">
      <section ref={scroller} aria-label="Planning de la semaine" className="relative min-w-0 flex-1 self-start overflow-x-auto rounded-lg border border-border bg-bg max-xl:w-full">
        <table className="w-full min-w-[760px] table-fixed border-collapse">
          <caption className="sr-only">
            Bons de travail planifiés par intervenant et par jour.{canEdit && " Utilisez le bouton Planifier de chaque bon pour le déplacer au clavier."}
          </caption>
          <colgroup>
            <col className="w-40 max-md:w-28" />
            {days.map((d) => <col key={d} />)}
          </colgroup>
          <thead>
            <tr className="border-b border-border bg-surface">
              <th scope="col" className="sticky left-0 z-10 bg-surface px-3 py-2 text-left text-sm font-medium text-muted">Intervenant</th>
              {days.map((d) => {
                const isToday = d === today;
                const weekend = at(d).getUTCDay() % 6 === 0;
                return (
                  <th
                    key={d}
                    scope="col"
                    aria-current={isToday ? "date" : undefined}
                    className={cn("px-2 py-2 text-left text-sm font-medium first-letter:uppercase", isToday ? "text-accent" : "text-muted", weekend && "bg-surface-sunken")}
                  >
                    <span className={cn("inline-block whitespace-nowrap first-letter:uppercase", isToday && "rounded-pill bg-accent-soft px-2 py-0.5")}>{dayHead.format(at(d))}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {technicians.map((t) => {
              const wl = weekLoad(t);
              const cap = t.capacityMinutes * days.filter((d) => !absenceOn(t.id, d) && at(d).getUTCDay() % 6 !== 0).length;
              return (
                <tr key={t.id} className="border-b border-border last:border-b-0">
                  <th scope="row" className="sticky left-0 z-10 bg-bg px-3 py-2 text-left align-top font-normal">
                    {linkTechnicians ? (
                      <Link href={`/intervenants/${t.id}`} className="block truncate font-medium text-text hover:text-accent hover:underline">{t.fullName}</Link>
                    ) : (
                      <span className="block truncate font-medium">{t.fullName}</span>
                    )}
                    {t.team && <span className="block truncate text-xs text-muted">{t.team}</span>}
                    <span className={cn("mt-1 block text-xs tabular", cap && wl > cap ? "font-medium text-danger" : "text-muted")}>
                      {wl ? fmtMinutes(wl) : "0 h"} / {cap ? fmtMinutes(cap) : "0 h"}
                    </span>
                  </th>
                  {days.map((d) => {
                    const items = cell(t.id, d);
                    const abs = absenceOn(t.id, d);
                    const load = items.reduce((s, it) => s + it.plannedMinutes, 0);
                    const pct = t.capacityMinutes ? Math.round((load / t.capacityMinutes) * 100) : 0;
                    const key = `${t.id}|${d}`;
                    const label = `${t.fullName}, ${dayLong.format(at(d))}`;
                    return (
                      <td
                        key={d}
                        aria-label={label}
                        {...dropProps(key, (item) => {
                          if (item.technicianId === t.id && item.day === d) return;
                          void assign(item, t.id, d);
                        })}
                        className={cn(
                          "h-24 border-l border-border p-1 align-top transition-colors",
                          at(d).getUTCDay() % 6 === 0 && "bg-surface",
                          d === today && "bg-accent-soft/40",
                          over === key && "bg-accent-soft outline-2 -outline-offset-2 outline-dashed outline-accent",
                        )}
                        style={abs ? { backgroundImage: "repeating-linear-gradient(135deg, transparent 0 8px, var(--mm-surface-sunken) 8px 16px)" } : undefined}
                      >
                        <div className="flex h-full flex-col gap-1.5">
                          {abs && (
                            <p className="flex items-center gap-1 text-xs font-medium text-muted">
                              <UserX className="size-3.5" aria-hidden /> Absent{abs.reason ? ` · ${abs.reason}` : ""}
                            </p>
                          )}
                          {items.length > 0 && <ul className="flex flex-col gap-1">{items.map((it) => chip(it, "grid"))}</ul>}
                          {load > 0 && (
                            <div className="mt-auto pt-1" title={`${fmtMinutes(load)} prévues sur ${fmtMinutes(t.capacityMinutes)}`}>
                              <div className="flex flex-wrap justify-between gap-x-1 text-xs tabular">
                                <span className={pct > 100 ? "font-semibold text-danger" : "text-muted"}>
                                  {pct > 100 ? "Surcharge" : "Charge"}
                                </span>
                                <span className={pct > 100 ? "font-semibold text-danger" : "text-muted"}>{short(load)}</span>
                              </div>
                              <div
                                role="meter"
                                aria-label={`Charge de ${label}`}
                                aria-valuemin={0}
                                aria-valuemax={t.capacityMinutes}
                                aria-valuenow={load}
                                className="mt-0.5 h-1 overflow-hidden rounded-pill bg-surface-sunken"
                              >
                                <div
                                  className={cn("h-full rounded-pill", pct > 100 ? "bg-danger" : pct >= 80 ? "bg-warning-strong" : "bg-success")}
                                  style={{ width: `${Math.min(pct, 100)}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <aside
        aria-labelledby="backlog-title"
        {...dropProps("backlog", (item) => {
          if (item.day) void unschedule(item);
        })}
        className={cn(
          "flex max-h-[calc(100vh-220px)] w-full shrink-0 flex-col rounded-lg border border-border bg-surface xl:w-72 max-xl:max-h-none",
          over === "backlog" && "bg-accent-soft outline-2 -outline-offset-2 outline-dashed outline-accent",
        )}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
          <h2 id="backlog-title" className="text-base font-semibold">À planifier</h2>
          <Badge tone={toPlan.length ? "accent" : "neutral"}>{toPlan.length}</Badge>
        </div>
        {canEdit && toPlan.length > 0 && (
          <p className="px-3 pt-2 text-xs text-muted">Glissez un bon sur une case du planning, ou utilisez son bouton Planifier.</p>
        )}
        {toPlan.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-muted">
            <Inbox className="size-6" aria-hidden />
            <p>Tous les bons de travail ouverts sont planifiés.</p>
            {canEdit && <p className="text-xs">Glissez un bon ici pour lui retirer sa date.</p>}
          </div>
        ) : (
          <ul className="flex flex-col gap-2 overflow-y-auto p-3">{toPlan.map((it) => chip(it, "backlog"))}</ul>
        )}
      </aside>

      {editing && (
        <ScheduleDialog
          item={editing}
          technicians={technicians}
          absences={absences}
          defaultDay={editing.day ?? (days.includes(today) ? today : days[0])}
          onClose={() => setEditing(null)}
          onAssign={assign}
          onUnschedule={unschedule}
        />
      )}
    </div>
  );
}

/* ---------- Planification au clavier, ou avec l'heure et la durée ---------- */

function ScheduleDialog({
  item,
  technicians,
  absences,
  defaultDay,
  onClose,
  onAssign,
  onUnschedule,
}: {
  item: PlanningItem;
  technicians: PlanningTech[];
  absences: PlanningAbsence[];
  defaultDay: string;
  onClose: () => void;
  onAssign: (item: PlanningItem, technicianId: string, day: string, extra: { time?: string; plannedMinutes?: number }) => Promise<string | null>;
  onUnschedule: (item: PlanningItem) => Promise<string | null>;
}) {
  const [tech, setTech] = React.useState(item.technicianId && technicians.some((t) => t.id === item.technicianId) ? item.technicianId : "");
  const [day, setDay] = React.useState(defaultDay);
  const [time, setTime] = React.useState(item.time ?? "08:00");
  const [hours, setHours] = React.useState(item.plannedMinutes ? String(Math.round((item.plannedMinutes / 60) * 100) / 100).replace(".", ",") : "");
  const [error, setError] = React.useState<string | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const abs = tech ? absences.find((a) => a.technicianId === tech && a.startsOn <= day && a.endsOn >= day) : undefined;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!tech) errs.tech = "Choisissez un intervenant.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) errs.day = "Choisissez un jour.";
    if (!/^\d{2}:\d{2}$/.test(time)) errs.time = "Heure invalide.";
    const h = hours.trim() ? Number(hours.replace(",", ".")) : 0;
    if (Number.isNaN(h) || h < 0 || h > 1000) errs.hours = "Durée invalide.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setError(null);
    const r = await onAssign(item, tech, day, { time, plannedMinutes: Math.round(h * 60) });
    setBusy(false);
    if (r) setError(r);
    else onClose();
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      busy={busy}
      title={`Planifier ${item.number}`}
      description={item.title}
      size="sm"
      footer={
        <>
          {item.day && (
            <Button
              type="button"
              variant="ghost"
              className="mr-auto"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const r = await onUnschedule(item);
                setBusy(false);
                if (r) setError(r);
                else onClose();
              }}
            >
              <CalendarX2 /> Retirer la date
            </Button>
          )}
          <Button type="submit" form="schedule-form" aria-busy={busy || undefined} disabled={busy}>
            {busy ? "Enregistrement…" : "Planifier"}
          </Button>
        </>
      }
    >
      <form id="schedule-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {error && <Alert tone="danger" title="Planification impossible">{error}</Alert>}
        <Field label="Intervenant" required error={errors.tech}>
          <NativeSelect
            value={tech}
            onChange={(e) => setTech(e.target.value)}
            placeholder="Choisir…"
            options={technicians.map((t) => ({ value: t.id, label: t.team ? `${t.fullName} (${t.team})` : t.fullName }))}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Jour" required error={errors.day}>
            <Input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
          <Field label="Heure" required error={errors.time}>
            <Input type="time" value={time} step={900} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        <Field label="Durée prévue" help="En heures, par exemple 1,5." error={errors.hours}>
          <Input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} suffix="h" />
        </Field>
        {abs && (
          <Alert tone="warning" title="Intervenant absent ce jour-là">
            {abs.reason ? `Motif : ${abs.reason}. ` : ""}Vous pouvez quand même lui affecter ce bon.
          </Alert>
        )}
      </form>
    </Dialog>
  );
}
