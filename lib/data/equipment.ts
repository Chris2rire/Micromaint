import "server-only";
import { z } from "zod";
import { sql } from "../db";
import { visibleSites, type CurrentUser } from "../auth";

export type EquipmentRow = {
  id: string; code: string; name: string; status: "active" | "stopped" | "scrapped"; criticality: number;
  familyName: string | null; locationName: string | null; siteName: string; openWorkOrders: number;
};

export async function listEquipment(user: CurrentUser, f: { q?: string; status?: string; siteId?: string; limit?: number } = {}) {
  const sites = visibleSites(user);
  const q = f.q?.trim() ? `%${f.q.trim()}%` : null;
  return sql<EquipmentRow[]>`
    select e.id, e.code, e.name, e.status, e.criticality, fa.name as family_name, l.name as location_name, s.name as site_name,
           (select count(*)::int from work_orders w where w.equipment_id = e.id and w.status not in ('closed','cancelled')) as open_work_orders
    from equipment e
    join sites s on s.id = e.site_id
    left join equipment_families fa on fa.id = e.family_id
    left join locations l on l.id = e.location_id
    where (${sites}::uuid[] is null or e.site_id = any(${sites}::uuid[]))
      and (${q}::text is null or e.code ilike ${q} or e.name ilike ${q} or e.serial_number ilike ${q})
      and (${f.status ?? null}::text is null or e.status = ${f.status ?? null})
      and (${f.siteId ?? null}::uuid is null or e.site_id = ${f.siteId ?? null})
    order by s.name, e.code
    limit ${f.limit ?? 500}`;
}

export type TreeNode = { id: string; label: string; code?: string; kind: "site" | "building" | "floor" | "zone" | "line" | "other" | "equipment"; href?: string; stopped?: boolean; children?: TreeNode[] };

/** Arbre géographique : site → emplacements → équipements (+ sous-équipements). */
export async function equipmentTree(user: CurrentUser): Promise<TreeNode[]> {
  const sites = visibleSites(user);
  const [siteRows, locs, eqs] = await Promise.all([
    sql<{ id: string; name: string }[]>`select id, name from sites where active and (${sites}::uuid[] is null or id = any(${sites}::uuid[])) order by name`,
    sql<{ id: string; siteId: string; parentId: string | null; name: string; kind: TreeNode["kind"] }[]>`
      select id, site_id, parent_id, name, kind from locations where (${sites}::uuid[] is null or site_id = any(${sites}::uuid[])) order by code`,
    sql<{ id: string; siteId: string; locationId: string | null; parentId: string | null; code: string; name: string; status: string }[]>`
      select id, site_id, location_id, parent_id, code, name, status from equipment
      where status <> 'scrapped' and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[])) order by code`,
  ]);
  const eqNode = (e: (typeof eqs)[number]): TreeNode => {
    const kids = eqs.filter((c) => c.parentId === e.id).map(eqNode);
    return { id: e.id, label: e.name, code: e.code, kind: "equipment", href: `/equipements/${e.id}`, stopped: e.status === "stopped", children: kids.length ? kids : undefined };
  };
  const locNode = (l: (typeof locs)[number]): TreeNode => {
    const children = [
      ...locs.filter((c) => c.parentId === l.id).map(locNode),
      ...eqs.filter((e) => e.locationId === l.id && !e.parentId).map(eqNode),
    ];
    return { id: l.id, label: l.name, kind: l.kind, children: children.length ? children : undefined };
  };
  return siteRows.map((s) => ({
    id: s.id,
    label: s.name,
    kind: "site" as const,
    children: [
      ...locs.filter((l) => l.siteId === s.id && !l.parentId).map(locNode),
      ...eqs.filter((e) => e.siteId === s.id && !e.locationId && !e.parentId).map(eqNode),
    ],
  }));
}

export type EquipmentDetail = {
  id: string; code: string; name: string; status: "active" | "stopped" | "scrapped"; criticality: number;
  siteId: string; siteName: string; locationId: string | null; locationPath: string | null;
  familyId: string | null; familyName: string | null; parentId: string | null; parentCode: string | null; parentName: string | null;
  manufacturer: string | null; model: string | null; serialNumber: string | null; commissionedOn: Date | null;
  purchaseValueCents: number | null; notes: string | null; createdAt: Date; updatedAt: Date;
  children: { id: string; code: string; name: string }[];
};

export async function getEquipment(user: CurrentUser, id: string): Promise<EquipmentDetail | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const sites = visibleSites(user);
  const [e] = await sql<Omit<EquipmentDetail, "children">[]>`
    with recursive chain as (
      select l.id, l.parent_id, l.name, 1 as depth from equipment e join locations l on l.id = e.location_id where e.id = ${id}
      union all
      select p.id, p.parent_id, p.name, c.depth + 1 from locations p join chain c on c.parent_id = p.id
    )
    select e.id, e.code, e.name, e.status, e.criticality, e.site_id, s.name as site_name, e.location_id,
           (select string_agg(name, ' › ' order by depth desc) from chain) as location_path,
           e.family_id, fa.name as family_name, e.parent_id, p.code as parent_code, p.name as parent_name,
           e.manufacturer, e.model, e.serial_number, e.commissioned_on, e.purchase_value_cents, e.notes, e.created_at, e.updated_at
    from equipment e
    join sites s on s.id = e.site_id
    left join equipment_families fa on fa.id = e.family_id
    left join equipment p on p.id = e.parent_id
    where e.id = ${id} and (${sites}::uuid[] is null or e.site_id = any(${sites}::uuid[]))`;
  if (!e) return null;
  const children = await sql<{ id: string; code: string; name: string }[]>`select id, code, name from equipment where parent_id = ${id} order by code`;
  return { ...e, children };
}

export type HistoryEvent = {
  at: Date; kind: "wo_closed" | "wo_open" | "request" | "move"; title: string; detail: string | null;
  href?: string; ref?: string; status?: string; woType?: string; minutes?: number | null;
};

export async function equipmentHistory(id: string): Promise<HistoryEvent[]> {
  const [wos, reqs, moves] = await Promise.all([
    sql<{ id: string; number: string; title: string; status: string; woType: string; createdAt: Date; closedAt: Date | null; report: string | null; minutes: number | null }[]>`
      select w.id, w.number, w.title, w.status, w.wo_type, w.created_at, w.closed_at, w.report,
             (select sum(minutes)::int from work_order_labor l where l.work_order_id = w.id) as minutes
      from work_orders w where w.equipment_id = ${id}`,
    sql<{ id: string; number: string; description: string; status: string; createdAt: Date; requester: string }[]>`
      select r.id, r.number, r.description, r.status, r.created_at, u.full_name as requester
      from work_requests r join users u on u.id = r.requested_by
      where r.equipment_id = ${id} and r.status not in ('converted')`,
    sql<{ movedAt: Date; fromName: string | null; toName: string | null; by: string | null }[]>`
      select m.moved_at, lf.name as from_name, lt.name as to_name, u.full_name as by
      from equipment_moves m left join locations lf on lf.id = m.from_location_id left join locations lt on lt.id = m.to_location_id
      left join users u on u.id = m.moved_by where m.equipment_id = ${id}`,
  ]);
  const ev: HistoryEvent[] = [
    ...wos.map((w) => ({
      at: w.closedAt ?? w.createdAt,
      kind: (w.status === "closed" ? "wo_closed" : "wo_open") as HistoryEvent["kind"],
      title: w.title, detail: w.report, href: `/bons/${w.id}`, ref: w.number, status: w.status, woType: w.woType, minutes: w.minutes,
    })),
    ...reqs.map((r) => ({
      at: r.createdAt, kind: "request" as const, title: r.description, detail: `Signalée par ${r.requester}`,
      href: `/demandes/${r.id}`, ref: r.number, status: r.status,
    })),
    ...moves.map((m) => ({
      at: m.movedAt, kind: "move" as const, title: `Déplacé : ${m.fromName ?? "—"} → ${m.toName ?? "—"}`, detail: m.by ? `Par ${m.by}` : null,
    })),
  ];
  return ev.sort((a, b) => +new Date(b.at) - +new Date(a.at));
}

/* ---------------- Référentiels pour les formulaires ---------------- */

export async function equipmentFormRefs(user: CurrentUser) {
  const sites = visibleSites(user);
  const [siteRows, locs, fams, parents] = await Promise.all([
    sql<{ id: string; name: string }[]>`select id, name from sites where active and (${sites}::uuid[] is null or id = any(${sites}::uuid[])) order by name`,
    sql<{ id: string; siteId: string; parentId: string | null; name: string }[]>`select id, site_id, parent_id, name from locations where (${sites}::uuid[] is null or site_id = any(${sites}::uuid[])) order by code`,
    sql<{ id: string; name: string }[]>`select id, name from equipment_families order by name`,
    sql<{ id: string; siteId: string; code: string; name: string }[]>`select id, site_id, code, name from equipment where status <> 'scrapped' and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[])) order by code`,
  ]);
  // Libellé hiérarchique des emplacements : « Bâtiment A › Ligne 2 »
  const byId = new Map(locs.map((l) => [l.id, l]));
  const path = (id: string): string => {
    const l = byId.get(id)!;
    return l.parentId ? `${path(l.parentId)} › ${l.name}` : l.name;
  };
  return {
    sites: siteRows,
    locations: locs.map((l) => ({ id: l.id, siteId: l.siteId, label: path(l.id) })).sort((a, b) => a.label.localeCompare(b.label, "fr")),
    families: fams,
    parents,
  };
}

/* ---------------- Écriture ---------------- */

const optText = z.string().trim().max(200).transform((v) => v || null);
export const equipmentSchema = z.object({
  siteId: z.string().uuid({ message: "Choisissez un site." }),
  code: z.string().trim().min(1, "Le code est obligatoire.").max(40, "40 caractères au maximum.").regex(/^[A-Za-z0-9._\-/]+$/, "Lettres, chiffres et . _ - / uniquement."),
  name: z.string().trim().min(1, "Le nom est obligatoire.").max(120, "120 caractères au maximum."),
  locationId: z.string().uuid().nullable(),
  familyId: z.string().uuid().nullable(),
  parentId: z.string().uuid().nullable(),
  criticality: z.coerce.number().int().min(1).max(4),
  status: z.enum(["active", "stopped", "scrapped"]),
  manufacturer: optText,
  model: optText,
  serialNumber: optText,
  commissionedOn: z.string().trim().transform((v) => v || null).refine((v) => !v || !Number.isNaN(Date.parse(v)), "Date invalide."),
  purchaseValue: z.string().trim().transform((v) => (v ? v.replace(/\s/g, "").replace(",", ".") : null))
    .refine((v) => v === null || (!Number.isNaN(Number(v)) && Number(v) >= 0), "Montant invalide."),
  notes: z.string().trim().max(4000).transform((v) => v || null),
});
export type EquipmentInput = z.infer<typeof equipmentSchema>;

export type SaveResult = { error: Record<string, string> } | { id: string };

export async function saveEquipment(user: CurrentUser, input: EquipmentInput, id?: string): Promise<SaveResult> {
  const sites = visibleSites(user);
  if (sites && !sites.includes(input.siteId)) throw new Error("Site non autorisé.");
  const cents = input.purchaseValue === null ? null : Math.round(Number(input.purchaseValue) * 100);
  return sql.begin(async (tx): Promise<SaveResult> => {
    const [dup] = await tx`select id from equipment where site_id = ${input.siteId} and lower(code) = lower(${input.code}) and id is distinct from ${id ?? null}`;
    if (dup) return { error: { code: "Ce code existe déjà sur ce site." } };
    if (id && input.parentId === id) return { error: { parentId: "Un équipement ne peut pas être son propre parent." } };
    if (!id) {
      const [r] = await tx<{ id: string }[]>`
        insert into equipment (site_id, code, name, location_id, family_id, parent_id, criticality, status, manufacturer, model,
                               serial_number, commissioned_on, purchase_value_cents, notes, created_by)
        values (${input.siteId}, ${input.code}, ${input.name}, ${input.locationId}, ${input.familyId}, ${input.parentId}, ${input.criticality},
                ${input.status}, ${input.manufacturer}, ${input.model}, ${input.serialNumber}, ${input.commissionedOn}, ${cents}, ${input.notes}, ${user.id})
        returning id`;
      await tx`insert into audit_log (entity_type, entity_id, action, user_id) values ('equipment', ${r.id}, 'create', ${user.id})`;
      return { id: r.id };
    }
    const [before] = await tx<{ locationId: string | null; siteId: string }[]>`select location_id, site_id from equipment where id = ${id} for update`;
    if (!before || (sites && !sites.includes(before.siteId))) throw new Error("Équipement introuvable.");
    await tx`
      update equipment set site_id = ${input.siteId}, code = ${input.code}, name = ${input.name}, location_id = ${input.locationId},
        family_id = ${input.familyId}, parent_id = ${input.parentId}, criticality = ${input.criticality}, status = ${input.status},
        manufacturer = ${input.manufacturer}, model = ${input.model}, serial_number = ${input.serialNumber},
        commissioned_on = ${input.commissionedOn}, purchase_value_cents = ${cents}, notes = ${input.notes}
      where id = ${id}`;
    if (before.locationId !== input.locationId) {
      await tx`insert into equipment_moves (equipment_id, from_location_id, to_location_id, moved_by) values (${id}, ${before.locationId}, ${input.locationId}, ${user.id})`;
    }
    await tx`insert into audit_log (entity_type, entity_id, action, user_id) values ('equipment', ${id}, 'update', ${user.id})`;
    return { id };
  });
}
