import "server-only";
import { z } from "zod";
import { sql } from "../db";
import { visibleSites, type CurrentUser } from "../auth";
import type { WoStatus, WoType } from "./workorders";

// Toutes les journées sont calculées à l'heure de Paris : un BT prévu à 23 h 30 reste sur son jour.
const TZ = "Europe/Paris";

export type PlanningSite = { id: string; code: string; name: string };
export type PlanningTech = { id: string; fullName: string; team: string | null; capacityMinutes: number };
export type PlanningAbsence = { technicianId: string; startsOn: string; endsOn: string; reason: string | null };
export type PlanningItem = {
  id: string; number: string; title: string; woType: WoType; priority: 1 | 2 | 3 | 4; status: WoStatus;
  plannedMinutes: number; day: string | null; time: string | null; technicianId: string | null; technician: string | null;
  equipmentCode: string | null; equipmentName: string | null; dueAt: Date | null; overdue: boolean; updatedAt: Date;
};

export type PlanningData = {
  sites: PlanningSite[]; siteId: string | null; from: string; days: string[];
  technicians: PlanningTech[]; absences: PlanningAbsence[]; scheduled: PlanningItem[]; backlog: PlanningItem[];
};

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Lundi de la semaine qui contient `day` (AAAA-MM-JJ), en calcul de calendrier pur. */
export function mondayOf(day: string) {
  const d = new Date(`${day}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}
export function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function todayParis() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

const itemColumns = sql`
  w.id, w.number, w.title, w.wo_type, w.priority, w.status, w.planned_minutes, w.due_at, w.updated_at,
  to_char(w.planned_start at time zone ${TZ}, 'YYYY-MM-DD') as day,
  to_char(w.planned_start at time zone ${TZ}, 'HH24:MI') as time,
  w.assigned_technician_id as technician_id, t.full_name as technician,
  e.code as equipment_code, e.name as equipment_name,
  (w.due_at < now() and w.status not in ('done','closed','cancelled')) as overdue`;

export async function getPlanning(user: CurrentUser, opts: { site?: string; week?: string; weekend?: boolean }): Promise<PlanningData> {
  const visible = visibleSites(user);
  const sites = await sql<PlanningSite[]>`
    select s.id, s.code, s.name from sites s
    where (${visible}::uuid[] is null or s.id = any(${visible}::uuid[]))
    order by (select count(*) from technicians t where t.site_id = s.id and t.active) desc, s.name`;
  const siteId = sites.find((s) => s.id === opts.site)?.id ?? sites[0]?.id ?? null;
  const from = mondayOf(isoDay.safeParse(opts.week).success ? opts.week! : todayParis());
  const to = addDays(from, 7); // exclusif

  if (!siteId) return { sites, siteId, from, days: [], technicians: [], absences: [], scheduled: [], backlog: [] };

  const [technicians, absences, scheduled, backlog] = await Promise.all([
    sql<PlanningTech[]>`
      select id, full_name, team, daily_capacity_minutes as capacity_minutes
      from technicians where site_id = ${siteId} and active order by team nulls last, full_name`,
    sql<PlanningAbsence[]>`
      select a.technician_id, a.starts_on::text as starts_on, a.ends_on::text as ends_on, a.reason
      from technician_absences a join technicians t on t.id = a.technician_id
      where t.site_id = ${siteId} and a.starts_on < ${to}::date and a.ends_on >= ${from}::date`,
    sql<PlanningItem[]>`
      select ${itemColumns}
      from work_orders w
      left join technicians t on t.id = w.assigned_technician_id
      left join equipment e on e.id = w.equipment_id
      where w.site_id = ${siteId} and w.status <> 'cancelled'
        and w.assigned_technician_id is not null and w.planned_start is not null
        and w.planned_start >= (${from}::date::timestamp at time zone ${TZ})
        and w.planned_start <  (${to}::date::timestamp at time zone ${TZ})
      order by w.planned_start, w.priority`,
    sql<PlanningItem[]>`
      select ${itemColumns}
      from work_orders w
      left join technicians t on t.id = w.assigned_technician_id
      left join equipment e on e.id = w.equipment_id
      where w.site_id = ${siteId} and w.status in ('draft','planned','waiting_parts')
        and (w.assigned_technician_id is null or w.planned_start is null)
      order by w.priority, w.due_at nulls last, w.created_at
      limit 200`,
  ]);

  // Le week-end n'apparaît que sur demande, ou s'il contient déjà quelque chose.
  const weekendUsed = scheduled.some((s) => s.day && s.day >= addDays(from, 5));
  const count = opts.weekend || weekendUsed ? 7 : 5;
  const days = Array.from({ length: count }, (_, i) => addDays(from, i));
  return { sites, siteId, from, days, technicians, absences, scheduled, backlog };
}

/* ---------------- Affectation ---------------- */

export const assignSchema = z.object({
  workOrderId: z.string().uuid(),
  technicianId: z.string().uuid(),
  day: isoDay,
  time: z.string().regex(/^\d{2}:\d{2}$/, "Heure invalide.").optional(),
  plannedMinutes: z.number().int().min(0).max(100000).optional(),
});

export type AssignResult = { ok: true; warnings: string[] } | { error: string };

const blocked: WoStatus[] = ["in_progress", "done", "closed", "cancelled"];
const blockedMsg: Partial<Record<WoStatus, string>> = {
  in_progress: "Ce bon de travail est en cours : il ne peut plus être déplacé dans le planning.",
  done: "Ce bon de travail est terminé.",
  closed: "Ce bon de travail est clôturé.",
  cancelled: "Ce bon de travail est annulé.",
};

export async function assignWorkOrder(user: CurrentUser, input: z.infer<typeof assignSchema>): Promise<AssignResult> {
  const sites = visibleSites(user);
  return sql.begin(async (tx) => {
    const [w] = await tx<{ siteId: string; status: WoStatus; plannedMinutes: number }[]>`
      select site_id, status, planned_minutes from work_orders
      where id = ${input.workOrderId} and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[])) for update`;
    if (!w) return { error: "Bon de travail introuvable." };
    if (blocked.includes(w.status)) return { error: blockedMsg[w.status]! };
    const [t] = await tx<{ fullName: string; capacity: number }[]>`
      select full_name, daily_capacity_minutes as capacity from technicians
      where id = ${input.technicianId} and site_id = ${w.siteId} and active`;
    if (!t) return { error: "Cet intervenant n'existe pas sur le site du bon de travail, ou il est inactif." };

    const minutes = input.plannedMinutes ?? w.plannedMinutes;
    await tx`
      update work_orders set
        assigned_technician_id = ${input.technicianId},
        planned_start = (${input.day}::date + coalesce(${input.time ?? null}::time, (planned_start at time zone ${TZ})::time, time '08:00'))
                        at time zone ${TZ},
        planned_minutes = ${minutes},
        status = case when status = 'draft' then 'planned' else status end,
        updated_at = now()
      where id = ${input.workOrderId}`;
    await tx`insert into audit_log (entity_type, entity_id, action, changes, user_id)
             values ('work_order', ${input.workOrderId}, 'planning:assign',
                     ${sql.json({ technicianId: input.technicianId, day: input.day, time: input.time ?? null, minutes })}, ${user.id})`;

    const warnings: string[] = [];
    const [abs] = await tx<{ reason: string | null }[]>`
      select reason from technician_absences
      where technician_id = ${input.technicianId} and ${input.day}::date between starts_on and ends_on limit 1`;
    if (abs) warnings.push(`${t.fullName} est absent ce jour-là${abs.reason ? ` (${abs.reason})` : ""}.`);
    const [load] = await tx<{ minutes: number }[]>`
      select coalesce(sum(planned_minutes), 0)::int as minutes from work_orders
      where assigned_technician_id = ${input.technicianId} and status <> 'cancelled'
        and (planned_start at time zone ${TZ})::date = ${input.day}::date`;
    if (t.capacity > 0 && load.minutes > t.capacity) {
      warnings.push(`Journée surchargée pour ${t.fullName} : ${fmtH(load.minutes)} prévues pour ${fmtH(t.capacity)} disponibles.`);
    }
    return { ok: true, warnings };
  });
}

/** Remet un BT dans la liste « à planifier » : on garde l'intervenant, on retire la date. */
export async function unscheduleWorkOrder(user: CurrentUser, workOrderId: string): Promise<{ ok: true } | { error: string }> {
  if (!z.string().uuid().safeParse(workOrderId).success) return { error: "Bon de travail introuvable." };
  const sites = visibleSites(user);
  return sql.begin(async (tx) => {
    const [w] = await tx<{ status: WoStatus }[]>`
      select status from work_orders
      where id = ${workOrderId} and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[])) for update`;
    if (!w) return { error: "Bon de travail introuvable." };
    if (blocked.includes(w.status)) return { error: blockedMsg[w.status]! };
    await tx`update work_orders set planned_start = null, updated_at = now() where id = ${workOrderId}`;
    await tx`insert into audit_log (entity_type, entity_id, action, user_id) values ('work_order', ${workOrderId}, 'planning:unschedule', ${user.id})`;
    return { ok: true as const };
  });
}

function fmtH(m: number) {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, "0")}` : `${h} h`;
}
