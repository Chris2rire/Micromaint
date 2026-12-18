import "server-only";
import { z } from "zod";
import { sql } from "../db";
import { visibleSites, type CurrentUser } from "../auth";
import { absenceReasons } from "../absence-reasons";

const TZ = "Europe/Paris";


export type TechnicianRow = {
  id: string; fullName: string; team: string | null; siteName: string; capacityMinutes: number; hourlyCostCents: number;
  active: boolean; imported: boolean; login: string | null;
  currentAbsence: { startsOn: string; endsOn: string; reason: string | null } | null;
  nextAbsence: { startsOn: string; endsOn: string; reason: string | null } | null;
};

export async function listTechnicians(user: CurrentUser, opts: { inactive?: boolean } = {}) {
  const sites = visibleSites(user);
  return sql<TechnicianRow[]>`
    select t.id, t.full_name, t.team, s.name as site_name, t.daily_capacity_minutes as capacity_minutes, t.hourly_cost_cents,
           t.active, t.imported, u.login,
           (select json_build_object('startsOn', a.starts_on, 'endsOn', a.ends_on, 'reason', a.reason)
              from technician_absences a where a.technician_id = t.id
               and (now() at time zone ${TZ})::date between a.starts_on and a.ends_on limit 1) as current_absence,
           (select json_build_object('startsOn', a.starts_on, 'endsOn', a.ends_on, 'reason', a.reason)
              from technician_absences a where a.technician_id = t.id
               and a.starts_on > (now() at time zone ${TZ})::date order by a.starts_on limit 1) as next_absence
    from technicians t
    join sites s on s.id = t.site_id
    left join users u on u.id = t.user_id
    where (${sites}::uuid[] is null or t.site_id = any(${sites}::uuid[]))
      and (${opts.inactive ?? false} or t.active)
    order by t.active desc, s.name, t.team nulls last, t.full_name`;
}

export type Absence = { id: string; startsOn: string; endsOn: string; reason: string | null; days: number; plannedCount: number };

export type TechnicianDetail = {
  id: string; fullName: string; team: string | null; siteId: string; siteName: string; capacityMinutes: number;
  hourlyCostCents: number; active: boolean; imported: boolean; login: string | null; updatedAt: Date;
  absences: Absence[];
};

export async function getTechnician(user: CurrentUser, id: string): Promise<TechnicianDetail | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const sites = visibleSites(user);
  const [t] = await sql<Omit<TechnicianDetail, "absences">[]>`
    select t.id, t.full_name, t.team, t.site_id, s.name as site_name, t.daily_capacity_minutes as capacity_minutes,
           t.hourly_cost_cents, t.active, t.imported, u.login, t.updated_at
    from technicians t join sites s on s.id = t.site_id left join users u on u.id = t.user_id
    where t.id = ${id} and (${sites}::uuid[] is null or t.site_id = any(${sites}::uuid[]))`;
  if (!t) return null;
  const absences = await sql<Absence[]>`
    select a.id, a.starts_on::text as starts_on, a.ends_on::text as ends_on, a.reason,
           (a.ends_on - a.starts_on + 1) as days,
           (select count(*)::int from work_orders w
             where w.assigned_technician_id = a.technician_id and w.status not in ('done','closed','cancelled')
               and (w.planned_start at time zone ${TZ})::date between a.starts_on and a.ends_on) as planned_count
    from technician_absences a where a.technician_id = ${id}
    order by a.starts_on desc limit 100`;
  return { ...t, absences };
}

/* ---------------- Absences ---------------- */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.");

export const absenceSchema = z
  .object({
    startsOn: day,
    endsOn: day,
    reason: z.enum(absenceReasons, { message: "Choisissez un motif." }),
    detail: z.string().trim().max(120, "120 caractères au maximum.").optional(),
  })
  .refine((a) => a.endsOn >= a.startsOn, { path: ["endsOn"], message: "La date de fin doit suivre la date de début." })
  .refine((a) => a.reason !== "Autre" || !!a.detail, { path: ["detail"], message: "Précisez le motif." });

export type AbsenceResult = { ok: true; plannedCount: number } | { error: string; field?: string };

export async function addAbsence(user: CurrentUser, technicianId: string, input: z.infer<typeof absenceSchema>): Promise<AbsenceResult> {
  const t = await getTechnician(user, technicianId);
  if (!t) return { error: "Intervenant introuvable." };
  const reason = input.detail ? `${input.reason} : ${input.detail}` : input.reason;
  return sql.begin(async (tx) => {
    await tx`select id from technicians where id = ${technicianId} for update`; // évite deux saisies simultanées qui se chevauchent
    const [clash] = await tx<{ startsOn: string; endsOn: string }[]>`
      select starts_on::text as starts_on, ends_on::text as ends_on from technician_absences
      where technician_id = ${technicianId} and starts_on <= ${input.endsOn}::date and ends_on >= ${input.startsOn}::date limit 1`;
    if (clash) {
      return { error: `Une absence est déjà saisie sur cette période (du ${fr(clash.startsOn)} au ${fr(clash.endsOn)}).`, field: "startsOn" };
    }
    const [a] = await tx<{ id: string }[]>`
      insert into technician_absences (technician_id, starts_on, ends_on, reason)
      values (${technicianId}, ${input.startsOn}, ${input.endsOn}, ${reason}) returning id`;
    await tx`insert into audit_log (entity_type, entity_id, action, changes, user_id)
             values ('technician', ${technicianId}, 'absence:add', ${sql.json({ absenceId: a.id, ...input })}, ${user.id})`;
    const [{ n }] = await tx<{ n: number }[]>`
      select count(*)::int as n from work_orders
      where assigned_technician_id = ${technicianId} and status not in ('done','closed','cancelled')
        and (planned_start at time zone ${TZ})::date between ${input.startsOn}::date and ${input.endsOn}::date`;
    return { ok: true as const, plannedCount: n };
  });
}

export async function deleteAbsence(user: CurrentUser, technicianId: string, absenceId: string): Promise<{ ok: true } | { error: string }> {
  const t = await getTechnician(user, technicianId);
  if (!t || !z.string().uuid().safeParse(absenceId).success) return { error: "Absence introuvable." };
  const r = await sql`delete from technician_absences where id = ${absenceId} and technician_id = ${technicianId} returning starts_on, ends_on`;
  if (!r.length) return { error: "Absence introuvable." };
  await sql`insert into audit_log (entity_type, entity_id, action, changes, user_id)
            values ('technician', ${technicianId}, 'absence:delete', ${sql.json({ absenceId })}, ${user.id})`;
  return { ok: true };
}

/* ---------------- Fiche intervenant ---------------- */

export const technicianSchema = z.object({
  fullName: z.string().trim().min(2, "Indiquez le nom.").max(120),
  team: z.string().trim().max(60).optional().transform((v) => v || null),
  siteId: z.string().uuid("Choisissez un site."),
  capacityHours: z.number({ message: "Durée invalide." }).min(0, "Durée invalide.").max(24, "24 h au maximum."),
  hourlyCost: z.number({ message: "Montant invalide." }).min(0, "Montant invalide.").max(10000),
});

export async function saveTechnician(
  user: CurrentUser,
  id: string | null,
  input: z.infer<typeof technicianSchema> & { active?: boolean },
): Promise<{ id: string } | { error: string; field?: string }> {
  const sites = visibleSites(user);
  if (sites && !sites.includes(input.siteId)) return { error: "Vous n'avez pas accès à ce site.", field: "siteId" };
  const minutes = Math.round(input.capacityHours * 60);
  const cents = Math.round(input.hourlyCost * 100);
  if (!id) {
    const [t] = await sql<{ id: string }[]>`
      insert into technicians (site_id, full_name, team, daily_capacity_minutes, hourly_cost_cents)
      values (${input.siteId}, ${input.fullName}, ${input.team}, ${minutes}, ${cents}) returning id`;
    await sql`insert into audit_log (entity_type, entity_id, action, user_id) values ('technician', ${t.id}, 'create', ${user.id})`;
    return { id: t.id };
  }
  const t = await getTechnician(user, id);
  if (!t) return { error: "Intervenant introuvable." };
  await sql`
    update technicians set full_name = ${input.fullName}, team = ${input.team}, site_id = ${input.siteId},
      daily_capacity_minutes = ${minutes}, hourly_cost_cents = ${cents},
      active = ${input.active ?? t.active}, updated_at = now()
    where id = ${id}`;
  await sql`insert into audit_log (entity_type, entity_id, action, user_id) values ('technician', ${id}, 'update', ${user.id})`;
  return { id };
}

export async function sitesFor(user: CurrentUser) {
  const sites = visibleSites(user);
  return sql<{ id: string; name: string }[]>`
    select id, name from sites where (${sites}::uuid[] is null or id = any(${sites}::uuid[])) order by name`;
}

function fr(d: string) {
  const [y, m, dd] = d.split("-");
  return `${dd}/${m}/${y}`;
}
