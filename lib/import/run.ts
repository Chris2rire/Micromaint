import "server-only";
import type postgres from "postgres";
import { sql } from "../db";
import { can, visibleSites, type CurrentUser } from "../auth";
import { toLocalInput } from "../format";
import type { ImportKind } from "./columns";
import { date, fold, num, slugCode, text, type ParsedFile } from "./parse";

export type RowStatus = "create" | "update" | "skip" | "error";
export type RowOutcome = { line: number; status: RowStatus; label: string; message?: string };
export type ImportReport = {
  kind: ImportKind;
  committed: boolean;
  total: number;
  counts: Record<RowStatus, number>;
  rows: RowOutcome[]; // 1 000 lignes au maximum pour l'affichage
  notes: string[];
  missing: string[];
  ignored: string[];
};

const MAX_SHOWN = 1000;

/** Sert à annuler la transaction après une vérification « à blanc » tout en gardant le rapport. */
class DryRun extends Error {
  constructor(public report: ImportReport) {
    super("dry-run");
  }
}

function newReport(kind: ImportKind, parsed: ParsedFile, commit: boolean): ImportReport {
  return {
    kind, committed: commit, total: parsed.rows.length,
    counts: { create: 0, update: 0, skip: 0, error: 0 },
    rows: [], notes: [], missing: parsed.missing, ignored: parsed.ignored,
  };
}

function push(r: ImportReport, o: RowOutcome) {
  r.counts[o.status]++;
  if (r.rows.length < MAX_SHOWN) r.rows.push(o);
}

/** Une ligne en erreur : message lisible, sans détail technique. */
class RowError extends Error {}

function friendly(e: unknown) {
  if (e instanceof RowError) return e.message;
  const m = e instanceof Error ? e.message : String(e);
  if (/unique|duplicate/i.test(m)) return "Doublon : cet élément existe déjà.";
  return "Ligne impossible à enregistrer (donnée refusée par la base).";
}

async function finish<T extends ImportReport>(commit: boolean, run: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  try {
    return (await sql.begin(async (tx) => {
      const r = await run(tx);
      if (!commit) throw new DryRun(r); // vérification : on annule tout
      return r;
    })) as T;
  } catch (e) {
    if (e instanceof DryRun) return e.report as T;
    throw e;
  }
}

type Site = { id: string; code: string; name: string };

async function loadSites(tx: postgres.TransactionSql, user: CurrentUser) {
  const sites = visibleSites(user);
  return tx<Site[]>`select id, code, name from sites where active and (${sites}::uuid[] is null or id = any(${sites}::uuid[])) order by name`;
}

function resolveSite(sites: Site[], v: string | null): Site {
  if (!v) {
    if (sites.length === 1) return sites[0];
    throw new RowError(`Site non renseigné : précisez-le (${sites.map((s) => s.code).join(", ")}).`);
  }
  const f = fold(v);
  const s = sites.find((x) => fold(x.code) === f || fold(x.name) === f);
  if (!s) throw new RowError(`Site « ${v} » inconnu ou non autorisé. Créez-le dans Paramétrage > Sites.`);
  return s;
}

/* ====================================================================== */
/*                               Équipements                              */
/* ====================================================================== */

const statusOf = (v: string | null) => {
  if (!v) return null;
  const f = fold(v);
  if (/^(en service|actif|active|service|ok|marche|en marche|fonctionnel)$/.test(f)) return "active";
  if (/^(a l arret|arret|arrete|en panne|panne|stopped|hs temporaire)$/.test(f)) return "stopped";
  if (/^(reforme|rebut|hors service|hs|demonte|scrapped|cede|vendu)$/.test(f)) return "scrapped";
  throw new RowError(`État « ${v} » non reconnu : En service, À l'arrêt ou Réformé.`);
};

const criticalityOf = (v: string | null) => {
  if (!v) return null;
  const n = Number(v.replace(",", "."));
  if (Number.isInteger(n) && n >= 1 && n <= 4) return n;
  const f = fold(v);
  if (/critique|vitale|tres haute/.test(f)) return 1;
  if (/importante|haute|elevee/.test(f)) return 2;
  if (/moyenne|normale/.test(f)) return 3;
  if (/faible|basse/.test(f)) return 4;
  throw new RowError(`Criticité « ${v} » non reconnue : 1, 2, 3 ou 4.`);
};

export async function importEquipment(user: CurrentUser, parsed: ParsedFile, opts: { commit: boolean; updateExisting: boolean }) {
  const report = newReport("equipements", parsed, opts.commit);
  if (parsed.missing.length) return report;
  const canUpdate = can(user, "equipment", "update");

  return finish(opts.commit, async (tx) => {
    const sites = await loadSites(tx, user);
    if (sites.length === 0) throw new Error("Aucun site accessible : créez d'abord un site dans Paramétrage.");

    // Caches
    const families = new Map<string, string>(); // code ou nom replié → id
    for (const f of await tx<{ id: string; code: string; name: string }[]>`select id, code, name from equipment_families`) {
      families.set(fold(f.code), f.id);
      families.set(fold(f.name), f.id);
    }
    const locs = await tx<{ id: string; siteId: string; parentId: string | null; code: string; name: string }[]>`
      select id, site_id, parent_id, code, name from locations where site_id = any(${sites.map((s) => s.id)}::uuid[])`;
    const locCodes = new Map<string, Set<string>>(); // site → codes utilisés
    for (const l of locs) (locCodes.get(l.siteId) ?? locCodes.set(l.siteId, new Set()).get(l.siteId)!).add(l.code.toUpperCase());
    const existing = new Map<string, { id: string; locationId: string | null }>(); // site|CODE → équipement
    for (const e of await tx<{ id: string; siteId: string; code: string; locationId: string | null }[]>`
      select id, site_id, code, location_id from equipment where site_id = any(${sites.map((s) => s.id)}::uuid[])`) {
      existing.set(`${e.siteId}|${e.code.toUpperCase()}`, { id: e.id, locationId: e.locationId });
    }
    const seenInFile = new Map<string, number>();
    const createdFamilies: string[] = [];
    const createdLocations: string[] = [];
    const parentsToSet: { line: number; id: string; siteId: string; parent: string; outcome: RowOutcome }[] = [];

    const familyId = async (v: string | null) => {
      if (!v) return null;
      const hit = families.get(fold(v));
      if (hit) return hit;
      let code = slugCode(v);
      while ((await tx`select 1 from equipment_families where code = ${code}`).length) code = `${code.slice(0, 26)}-${Math.floor(Math.random() * 900 + 100)}`;
      const [f] = await tx<{ id: string }[]>`insert into equipment_families (code, name) values (${code}, ${v.trim()}) returning id`;
      families.set(fold(v), f.id);
      families.set(fold(code), f.id);
      createdFamilies.push(v.trim());
      return f.id;
    };

    const locationId = async (site: Site, v: string | null) => {
      if (!v) return null;
      const parts = v.split(/\s*(?:>|›|»|\/|\\)\s*/).map((p) => p.trim()).filter(Boolean);
      let parent: string | null = null;
      for (let depth = 0; depth < parts.length; depth++) {
        const name = parts[depth];
        const f = fold(name);
        const hit = locs.find((l) => l.siteId === site.id && l.parentId === parent && (fold(l.name) === f || fold(l.code) === f));
        if (hit) {
          parent = hit.id;
          continue;
        }
        const used = locCodes.get(site.id) ?? locCodes.set(site.id, new Set()).get(site.id)!;
        let code = slugCode(name);
        for (let i = 2; used.has(code); i++) code = `${slugCode(name).slice(0, 26)}-${i}`;
        used.add(code);
        const kind = depth === 0 ? "building" : "zone";
        const [l]: { id: string }[] = await tx<{ id: string }[]>`
          insert into locations (site_id, parent_id, code, name, kind) values (${site.id}, ${parent}, ${code}, ${name}, ${kind}) returning id`;
        locs.push({ id: l.id, siteId: site.id, parentId: parent, code, name });
        createdLocations.push(`${site.name} › ${parts.slice(0, depth + 1).join(" › ")}`);
        parent = l.id;
      }
      return parent;
    };

    for (const row of parsed.rows) {
      const v = row.values;
      const code = text(v.code);
      const name = text(v.name);
      const label = [code, name].filter(Boolean).join(" — ") || "(ligne vide)";
      try {
        await tx.savepoint(async (sp) => {
          if (!code) throw new RowError("Code obligatoire.");
          if (code.length > 40 || !/^[A-Za-z0-9._\-/]+$/.test(code)) throw new RowError(`Code « ${code} » invalide : 40 caractères au plus, lettres, chiffres et . _ - / uniquement (pas d'espace).`);
          const site = resolveSite(sites, text(v.site));
          const key = `${site.id}|${code.toUpperCase()}`;
          if (seenInFile.has(key)) throw new RowError(`Code en double dans le fichier (déjà ligne ${seenInFile.get(key)}).`);
          seenInFile.set(key, row.line);
          const status = statusOf(text(v.status));
          const criticality = criticalityOf(text(v.criticality));
          const value = num(v.value);
          if (value !== null && (Number.isNaN(value) || value < 0)) throw new RowError(`Valeur d'achat « ${text(v.value)} » illisible.`);
          const comm = date(v.commissioned);
          if (comm === "invalid") throw new RowError(`Date de mise en service « ${text(v.commissioned)} » illisible (format attendu : 15/03/2021).`);
          const commissioned = comm ? toLocalInput(comm.at).slice(0, 10) : null;
          const cents = value === null ? null : Math.round(value * 100);
          const ex = existing.get(key);
          if (ex && !opts.updateExisting) {
            push(report, { line: row.line, status: "skip", label, message: "Existe déjà : ignoré (mise à jour désactivée)." });
            return;
          }
          if (ex && !canUpdate) throw new RowError("Existe déjà, et votre profil ne permet pas de modifier les équipements.");
          if (!ex && !name) throw new RowError("Nom obligatoire pour un nouvel équipement.");
          if (name && name.length > 120) throw new RowError("Nom trop long (120 caractères au maximum).");

          const fam = await familyId(text(v.family));
          const loc = await locationId(site, text(v.location));
          const t = (k: string, max = 200) => {
            const s = text(v[k]);
            return s ? s.slice(0, max) : null;
          };
          let id: string;
          let outcome: RowOutcome;
          if (ex) {
            await sp`
              update equipment set
                name = coalesce(${name}, name), location_id = coalesce(${loc}, location_id), family_id = coalesce(${fam}, family_id),
                criticality = coalesce(${criticality}, criticality), status = coalesce(${status}, status),
                manufacturer = coalesce(${t("manufacturer")}, manufacturer), model = coalesce(${t("model")}, model),
                serial_number = coalesce(${t("serial")}, serial_number), commissioned_on = coalesce(${commissioned}::date, commissioned_on),
                purchase_value_cents = coalesce(${cents}, purchase_value_cents), notes = coalesce(${t("notes", 4000)}, notes)
              where id = ${ex.id}`;
            if (loc && loc !== ex.locationId) {
              await sp`insert into equipment_moves (equipment_id, from_location_id, to_location_id, moved_by, comment) values (${ex.id}, ${ex.locationId}, ${loc}, ${user.id}, 'Import')`;
            }
            await sp`insert into audit_log (entity_type, entity_id, action, user_id) values ('equipment', ${ex.id}, 'import:update', ${user.id})`;
            id = ex.id;
            outcome = { line: row.line, status: "update", label };
          } else {
            const [e] = await sp<{ id: string }[]>`
              insert into equipment (site_id, code, name, location_id, family_id, criticality, status, manufacturer, model,
                                     serial_number, commissioned_on, purchase_value_cents, notes, created_by)
              values (${site.id}, ${code}, ${name}, ${loc}, ${fam}, ${criticality ?? 2}, ${status ?? "active"}, ${t("manufacturer")}, ${t("model")},
                      ${t("serial")}, ${commissioned}, ${cents}, ${t("notes", 4000)}, ${user.id})
              returning id`;
            await sp`insert into audit_log (entity_type, entity_id, action, user_id) values ('equipment', ${e.id}, 'import:create', ${user.id})`;
            existing.set(key, { id: e.id, locationId: loc });
            id = e.id;
            outcome = { line: row.line, status: "create", label };
          }
          const parent = text(v.parent);
          if (parent) parentsToSet.push({ line: row.line, id, siteId: site.id, parent, outcome });
          push(report, outcome);
        });
      } catch (e) {
        push(report, { line: row.line, status: "error", label, message: friendly(e) });
      }
    }

    // Deuxième passe : les parents peuvent être plus bas dans le fichier.
    for (const p of parentsToSet) {
      const parent = existing.get(`${p.siteId}|${p.parent.toUpperCase()}`);
      if (!parent) p.outcome.message = `Équipement parent « ${p.parent} » introuvable sur ce site : lien non créé.`;
      else if (parent.id === p.id) p.outcome.message = "Un équipement ne peut pas être son propre parent : lien non créé.";
      else await tx`update equipment set parent_id = ${parent.id} where id = ${p.id}`;
    }

    if (createdFamilies.length) report.notes.push(`${createdFamilies.length} famille(s) créée(s) : ${createdFamilies.slice(0, 15).join(", ")}${createdFamilies.length > 15 ? "…" : ""}`);
    if (createdLocations.length) report.notes.push(`${createdLocations.length} emplacement(s) créé(s) : ${createdLocations.slice(0, 10).join(" ; ")}${createdLocations.length > 10 ? "…" : ""}`);
    return report;
  });
}

/* ====================================================================== */
/*                     Historique des bons de travail                     */
/* ====================================================================== */

const typeOf = (v: string | null) => {
  if (!v) throw new RowError("Type obligatoire : Correctif, Préventif, Réglementaire ou Amélioration.");
  const f = fold(v);
  if (/^(correctif|corrective|curatif|depannage|panne|reparation|cor|c)$/.test(f)) return "corrective";
  if (/^(preventif|preventive|systematique|conditionnel|prev|p|entretien)$/.test(f)) return "preventive";
  if (/^(reglementaire|controle reglementaire|legal|obligatoire|verification|reg|r)$/.test(f)) return "regulatory";
  if (/^(amelioration|travaux neufs|travaux|modification|ameliorative|amel|a)$/.test(f)) return "improvement";
  throw new RowError(`Type « ${v} » non reconnu : Correctif, Préventif, Réglementaire ou Amélioration.`);
};

export async function importHistory(user: CurrentUser, parsed: ParsedFile, opts: { commit: boolean }) {
  const report = newReport("historique", parsed, opts.commit);
  if (parsed.missing.length) return report;

  return finish(opts.commit, async (tx) => {
    const sites = await loadSites(tx, user);
    if (sites.length === 0) throw new Error("Aucun site accessible.");
    const siteIds = sites.map((s) => s.id);
    const equipment = new Map<string, { id: string; siteId: string }[]>();
    for (const e of await tx<{ id: string; siteId: string; code: string }[]>`select id, site_id, code from equipment where site_id = any(${siteIds}::uuid[])`) {
      const k = e.code.toUpperCase();
      (equipment.get(k) ?? equipment.set(k, []).get(k)!).push({ id: e.id, siteId: e.siteId });
    }
    const techs = new Map<string, { id: string; cost: number }>(); // site|nom replié
    for (const t of await tx<{ id: string; siteId: string; fullName: string; hourlyCostCents: number }[]>`
      select id, site_id, full_name, hourly_cost_cents from technicians where site_id = any(${siteIds}::uuid[]) order by active desc`) {
      const k = `${t.siteId}|${fold(t.fullName)}`;
      if (!techs.has(k)) techs.set(k, { id: t.id, cost: t.hourlyCostCents });
    }
    const refs = new Set(
      (await tx<{ siteId: string; externalRef: string }[]>`select site_id, external_ref from work_orders where external_ref is not null and site_id = any(${siteIds}::uuid[])`)
        .map((r) => `${r.siteId}|${r.externalRef.toUpperCase()}`),
    );
    const refLines = new Map<string, number>();
    const createdTechs: string[] = [];

    const technician = async (siteId: string, name: string) => {
      const k = `${siteId}|${fold(name)}`;
      const hit = techs.get(k);
      if (hit) return hit;
      const [t] = await tx<{ id: string }[]>`
        insert into technicians (site_id, full_name, hourly_cost_cents, active, imported) values (${siteId}, ${name}, 0, false, true) returning id`;
      const r = { id: t.id, cost: 0 };
      techs.set(k, r);
      createdTechs.push(name);
      return r;
    };

    for (const row of parsed.rows) {
      const v = row.values;
      const ref = text(v.ref);
      const eqCode = text(v.equipment);
      const title = text(v.title);
      const label = [ref ? `n° ${ref}` : null, eqCode, title].filter(Boolean).join(" — ") || "(ligne vide)";
      try {
        await tx.savepoint(async (sp) => {
          if (!eqCode) throw new RowError("Code équipement obligatoire.");
          let candidates = equipment.get(eqCode.toUpperCase()) ?? [];
          if (candidates.length === 0) throw new RowError(`Équipement « ${eqCode} » introuvable : importez d'abord les équipements.`);
          const siteText = text(v.site);
          if (siteText) {
            const site = resolveSite(sites, siteText);
            candidates = candidates.filter((c) => c.siteId === site.id);
            if (candidates.length === 0) throw new RowError(`Équipement « ${eqCode} » introuvable sur le site « ${siteText} ».`);
          }
          if (candidates.length > 1) throw new RowError(`Le code « ${eqCode} » existe sur plusieurs sites : renseignez la colonne Site.`);
          const eq = candidates[0];

          if (ref) {
            const k = `${eq.siteId}|${ref.toUpperCase()}`;
            if (refLines.has(k)) throw new RowError(`Ancien n° en double dans le fichier (déjà ligne ${refLines.get(k)}).`);
            if (refs.has(k)) {
              push(report, { line: row.line, status: "skip", label, message: "Déjà dans Octopus (même ancien n°) : ignoré." });
              return;
            }
            refLines.set(k, row.line);
          }
          const woType = typeOf(text(v.type));
          if (!title) throw new RowError("Intitulé obligatoire.");
          const start = date(v.start);
          if (start === null) throw new RowError("Date de début obligatoire.");
          if (start === "invalid") throw new RowError(`Date de début « ${text(v.start)} » illisible (format attendu : 15/03/2024 ou 15/03/2024 08:30).`);
          if (start.at.getTime() > Date.now() + 86400000) throw new RowError("Date de début dans le futur : l'historique ne concerne que des interventions passées.");
          const hours = num(v.hours);
          if (hours !== null && (Number.isNaN(hours) || hours < 0 || hours > 2000)) throw new RowError(`Temps passé « ${text(v.hours)} » illisible.`);
          const minutes = hours ? Math.round(hours * 60) : 0;
          const endRaw = date(v.end);
          if (endRaw === "invalid") throw new RowError(`Date de fin « ${text(v.end)} » illisible.`);
          let end = endRaw ? endRaw.at : new Date(start.at.getTime() + minutes * 60000);
          // Fin sans heure le même jour que le début : on ajoute le temps passé.
          if (endRaw && !endRaw.hasTime && toLocalInput(endRaw.at).slice(0, 10) === toLocalInput(start.at).slice(0, 10)) end = new Date(start.at.getTime() + minutes * 60000);
          if (end < start.at) throw new RowError("La date de fin est avant la date de début.");
          const money = (k: string, labelName: string) => {
            const n = num(v[k]);
            if (n === null) return null;
            if (Number.isNaN(n) || n < 0) throw new RowError(`${labelName} « ${text(v[k])} » illisible.`);
            return Math.round(n * 100);
          };
          const laborGiven = money("laborCost", "Coût main-d'œuvre");
          const parts = money("partsCost", "Coût pièces") ?? 0;
          const sub = money("subcontractCost", "Coût sous-traitance") ?? 0;
          const downtime = num(v.downtime);
          if (downtime !== null && (Number.isNaN(downtime) || downtime < 0)) throw new RowError(`Arrêt de production « ${text(v.downtime)} » illisible.`);
          const prioRaw = num(v.priority);
          if (prioRaw !== null && !(Number.isInteger(prioRaw) && prioRaw >= 1 && prioRaw <= 4)) throw new RowError("Priorité : 1, 2, 3 ou 4.");

          const techName = text(v.technician);
          const tech = techName ? await technician(eq.siteId, techName.slice(0, 120)) : minutes > 0 ? await technician(eq.siteId, "Intervenant non renseigné") : null;
          const labor = laborGiven ?? (tech ? Math.round((minutes * tech.cost) / 60) : 0);

          const [wo] = await sp<{ id: string }[]>`
            insert into work_orders (site_id, equipment_id, wo_type, title, priority, status, started_at, finished_at, closed_at, closed_by,
                                     report, downtime_minutes, labor_cost_cents, parts_cost_cents, subcontract_cost_cents,
                                     planned_minutes, external_ref, created_by, created_at)
            values (${eq.siteId}, ${eq.id}, ${woType}, ${title.slice(0, 160)}, ${prioRaw ?? 3}, 'closed', ${start.at}, ${end}, ${end}, ${user.id},
                    ${text(v.report)}, ${downtime === null ? null : Math.round(downtime)}, ${labor}, ${parts}, ${sub},
                    ${minutes}, ${ref}, ${user.id}, ${start.at})
            returning id`;
          if (tech && minutes > 0) {
            await sp`insert into work_order_labor (work_order_id, technician_id, kind, started_at, ended_at, minutes, hourly_cost_cents, comment)
                     values (${wo.id}, ${tech.id}, 'work', ${start.at}, ${new Date(start.at.getTime() + minutes * 60000)}, ${minutes},
                             ${Math.round((labor * 60) / minutes)}, 'Import de l''historique')`;
          }
          await sp`insert into audit_log (entity_type, entity_id, action, user_id) values ('work_order', ${wo.id}, 'import:create', ${user.id})`;
          if (ref) refs.add(`${eq.siteId}|${ref.toUpperCase()}`);
          push(report, { line: row.line, status: "create", label });
        });
      } catch (e) {
        push(report, { line: row.line, status: "error", label, message: friendly(e) });
      }
    }
    if (createdTechs.length) report.notes.push(`${createdTechs.length} ancien(s) intervenant(s) ajouté(s), désactivé(s) : ${createdTechs.slice(0, 15).join(", ")}${createdTechs.length > 15 ? "…" : ""}. Leur coût horaire est à 0 € : complétez-le dans Paramétrage si besoin.`);
    return report;
  });
}
