import "server-only";
import { z } from "zod";
import { sql } from "../db";
import { can, visibleSites, type CurrentUser } from "../auth";

export type RequestStatus = "new" | "info_requested" | "accepted" | "rejected" | "converted" | "cancelled";

export type RequestRow = {
  id: string; number: string; description: string; urgency: 1 | 2 | 3 | 4; status: RequestStatus; createdAt: Date;
  equipmentId: string | null; equipmentCode: string | null; equipmentName: string | null; requester: string; siteName: string;
};

/** Le demandeur ne voit que ses propres demandes ; les autres profils voient celles de leurs sites. */
const ownOnly = (u: CurrentUser) => !can(u, "work_requests", "read");

export async function listRequests(user: CurrentUser, f: { status?: string; q?: string } = {}) {
  const sites = visibleSites(user);
  const mine = ownOnly(user) ? user.id : null;
  const q = f.q?.trim() ? `%${f.q.trim()}%` : null;
  const statuses = f.status === "todo" ? ["new", "info_requested"] : f.status ? [f.status] : null;
  return sql<RequestRow[]>`
    select r.id, r.number, r.description, r.urgency, r.status, r.created_at, r.equipment_id,
           e.code as equipment_code, e.name as equipment_name, u.full_name as requester, s.name as site_name
    from work_requests r
    join users u on u.id = r.requested_by
    join sites s on s.id = r.site_id
    left join equipment e on e.id = r.equipment_id
    where (${sites}::uuid[] is null or r.site_id = any(${sites}::uuid[]))
      and (${mine}::uuid is null or r.requested_by = ${mine})
      and (${statuses}::text[] is null or r.status = any(${statuses}::text[]))
      and (${q}::text is null or r.number ilike ${q} or r.description ilike ${q} or e.code ilike ${q} or e.name ilike ${q})
    order by (r.status in ('new','info_requested')) desc, r.urgency, r.created_at desc
    limit 300`;
}

export type RequestDetail = RequestRow & {
  siteId: string; requestedBy: string; locationName: string | null; reviewComment: string | null; reviewer: string | null;
  reviewedAt: Date | null; workOrderId: string | null; workOrderNumber: string | null; workOrderStatus: string | null;
  history: { at: Date; action: string; user: string | null; comment: string | null }[];
};

export async function getRequest(user: CurrentUser, id: string): Promise<RequestDetail | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const sites = visibleSites(user);
  const mine = ownOnly(user) ? user.id : null;
  const [r] = await sql<Omit<RequestDetail, "history">[]>`
    select r.id, r.number, r.description, r.urgency, r.status, r.created_at, r.equipment_id, r.site_id, r.requested_by,
           e.code as equipment_code, e.name as equipment_name, u.full_name as requester, s.name as site_name,
           l.name as location_name, r.review_comment, rv.full_name as reviewer, r.reviewed_at,
           r.work_order_id, w.number as work_order_number, w.status as work_order_status
    from work_requests r
    join users u on u.id = r.requested_by
    join sites s on s.id = r.site_id
    left join equipment e on e.id = r.equipment_id
    left join locations l on l.id = coalesce(r.location_id, e.location_id)
    left join users rv on rv.id = r.reviewed_by
    left join work_orders w on w.id = r.work_order_id
    where r.id = ${id}
      and (${sites}::uuid[] is null or r.site_id = any(${sites}::uuid[]))
      and (${mine}::uuid is null or r.requested_by = ${mine})`;
  if (!r) return null;
  const history = await sql<{ at: Date; action: string; user: string | null; comment: string | null }[]>`
    select a.at, a.action, u.full_name as user, a.changes->>'comment' as comment
    from audit_log a left join users u on u.id = a.user_id
    where a.entity_type = 'work_request' and a.entity_id = ${id} order by a.at`;
  return { ...r, history };
}

export async function requestFormRefs(user: CurrentUser) {
  const sites = visibleSites(user);
  return sql<{ id: string; code: string; name: string; siteName: string; locationName: string | null }[]>`
    select e.id, e.code, e.name, s.name as site_name, l.name as location_name
    from equipment e join sites s on s.id = e.site_id left join locations l on l.id = e.location_id
    where e.status <> 'scrapped' and (${sites}::uuid[] is null or e.site_id = any(${sites}::uuid[]))
    order by e.code`;
}

export const requestSchema = z.object({
  equipmentId: z.uuid({ error: "Choisissez l'équipement concerné." }),
  description: z.string().trim().min(5, "Décrivez le problème en quelques mots (5 caractères au minimum).").max(4000),
  urgency: z.coerce.number().int().min(1).max(4),
});

export async function createRequest(user: CurrentUser, input: z.infer<typeof requestSchema>) {
  const sites = visibleSites(user);
  return sql.begin(async (tx) => {
    const [e] = await tx<{ siteId: string }[]>`select site_id from equipment where id = ${input.equipmentId}`;
    if (!e || (sites && !sites.includes(e.siteId))) throw new Error("Équipement non autorisé.");
    const [r] = await tx<{ id: string; number: string }[]>`
      insert into work_requests (site_id, equipment_id, requested_by, description, urgency)
      values (${e.siteId}, ${input.equipmentId}, ${user.id}, ${input.description}, ${input.urgency})
      returning id, number`;
    await tx`insert into audit_log (entity_type, entity_id, action, user_id) values ('work_request', ${r.id}, 'create', ${user.id})`;
    return r;
  });
}

async function lockRequest(tx: postgres.TransactionSql, user: CurrentUser, id: string) {
  const sites = visibleSites(user);
  const [r] = await tx<{ status: RequestStatus; siteId: string; requestedBy: string; description: string; equipmentId: string | null; urgency: number; locationId: string | null }[]>`
    select status, site_id, requested_by, description, equipment_id, urgency, location_id from work_requests where id = ${id} for update`;
  if (!r || (sites && !sites.includes(r.siteId))) throw new Error("Demande introuvable.");
  return r;
}

const log = (tx: postgres.TransactionSql, id: string, user: CurrentUser, action: string, comment?: string | null) =>
  tx`insert into audit_log (entity_type, entity_id, action, changes, user_id)
     values ('work_request', ${id}, ${action}, ${comment ? sql.json({ comment }) : null}, ${user.id})`;

export type ReviewAction = "accept" | "reject" | "request_info";

/** Accepter, refuser (motif obligatoire) ou demander un complément. */
export async function reviewRequest(user: CurrentUser, id: string, action: ReviewAction, comment: string | null) {
  return sql.begin(async (tx) => {
    const r = await lockRequest(tx, user, id);
    if (!["new", "info_requested", "accepted"].includes(r.status)) return { error: "Cette demande a déjà été traitée." };
    if (action === "reject" && !comment) return { error: "Indiquez le motif du refus." };
    if (action === "request_info" && !comment) return { error: "Précisez l'information attendue." };
    const status = action === "accept" ? "accepted" : action === "reject" ? "rejected" : "info_requested";
    await tx`update work_requests set status = ${status}, review_comment = ${comment}, reviewed_by = ${user.id}, reviewed_at = now() where id = ${id}`;
    await log(tx, id, user, `status:${status}`, comment);
    return { ok: true };
  });
}

/** Le demandeur complète sa demande : le complément est ajouté à la description et la demande repart en « Nouvelle ». */
export async function answerRequest(user: CurrentUser, id: string, text: string) {
  return sql.begin(async (tx) => {
    const r = await lockRequest(tx, user, id);
    if (r.requestedBy !== user.id && !can(user, "work_requests", "update")) return { error: "Seul le demandeur peut compléter sa demande." };
    if (r.status !== "info_requested") return { error: "Aucun complément n'est attendu sur cette demande." };
    await tx`update work_requests set status = 'new', description = ${r.description + "\n\nComplément : " + text} where id = ${id}`;
    await log(tx, id, user, "answer", text);
    return { ok: true };
  });
}

export const convertSchema = z.object({
  title: z.string().trim().min(3, "L'intitulé est obligatoire.").max(160),
  woType: z.enum(["corrective", "preventive", "regulatory", "improvement"]),
  priority: z.coerce.number().int().min(1).max(4),
  technicianId: z.string().uuid().nullable(),
  dueAt: z.date().nullable(),
  plannedMinutes: z.coerce.number().int().min(0).max(100000),
});

/** Crée le bon de travail à partir de la demande (dans une seule transaction). */
export async function convertRequest(user: CurrentUser, id: string, input: z.infer<typeof convertSchema>) {
  return sql.begin(async (tx) => {
    const r = await lockRequest(tx, user, id);
    if (r.status === "converted") return { error: "Cette demande a déjà été transformée en bon de travail." };
    if (!["new", "info_requested", "accepted"].includes(r.status)) return { error: "Cette demande ne peut plus être transformée." };
    const [wo] = await tx<{ id: string; number: string }[]>`
      insert into work_orders (site_id, equipment_id, location_id, wo_type, title, description, priority, status,
                               due_at, planned_minutes, assigned_technician_id, created_by)
      values (${r.siteId}, ${r.equipmentId}, ${r.locationId}, ${input.woType}, ${input.title}, ${r.description}, ${input.priority},
              ${input.technicianId ? "planned" : "draft"}, ${input.dueAt}, ${input.plannedMinutes}, ${input.technicianId}, ${user.id})
      returning id, number`;
    await tx`update work_requests set status = 'converted', work_order_id = ${wo.id}, reviewed_by = ${user.id}, reviewed_at = now() where id = ${id}`;
    await log(tx, id, user, "status:converted", wo.number);
    await tx`insert into audit_log (entity_type, entity_id, action, changes, user_id)
             values ('work_order', ${wo.id}, 'create', ${sql.json({ fromRequest: id })}, ${user.id})`;
    return { ok: true, workOrderId: wo.id };
  });
}

import type postgres from "postgres";
