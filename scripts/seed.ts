// Données de démonstration (à ne pas lancer sur la base de production).
// Usage : npm run db:seed   — vide les tables métier puis les remplit.
// Tous les comptes de démo ont le mot de passe « octopus ».
import postgres from "postgres";
import { hash } from "@node-rs/argon2";

const sql = postgres(process.env.DATABASE_URL ?? "postgres://octopus:octopus@localhost:5432/octopus", {
  max: 1,
  onnotice: () => {},
});

const daysAgo = (d: number, h = 9) => {
  const x = new Date();
  x.setUTCDate(x.getUTCDate() - d);
  x.setUTCHours(h, 0, 0, 0);
  return x;
};

async function main() {
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_SEED) {
    throw new Error("Refus : seed en production. Définir ALLOW_SEED=1 pour forcer.");
  }
  const pw = await hash("octopus");

  await sql.begin(async (tx) => {
    await tx.unsafe(`
      truncate audit_log, attachments, work_order_labor, work_order_steps, work_order_subcontracts,
        stock_movements, work_requests, work_orders, preventive_plan_parts, preventive_plans,
        meter_readings, meters, equipment_moves, equipment_parts, contract_equipment, equipment,
        locations, technician_skills, certifications, technician_absences, technicians,
        sessions, user_sites, users, sites, equipment_families, failure_codes, task_list_steps, task_lists,
        dashboard_layouts, saved_filters cascade;
      alter sequence work_order_seq restart with 1;
      alter sequence work_request_seq restart with 1;
    `);

    const roles = Object.fromEntries(
      (await tx<{ id: string; name: string }[]>`select id, name from roles`).map((r) => [r.name, r.id]),
    );

    const [site] = await tx`insert into sites (code, name, address) values ('PRINC', 'Usine principale', 'Zone industrielle') returning id`;
    const [site2] = await tx`insert into sites (code, name) values ('DEPOT', 'Dépôt logistique') returning id`;

    const users = [
      { login: "admin", name: "Administrateur", role: "admin", all: true },
      { login: "cmartin", name: "Claire Martin", role: "responsable", all: true },
      { login: "kbenali", name: "Karim Benali", role: "technicien", all: false },
      { login: "jroux", name: "Julie Roux", role: "technicien", all: false },
      { login: "lfaure", name: "Lucas Faure", role: "magasinier", all: false },
      { login: "pdurand", name: "Pauline Durand", role: "demandeur", all: false },
    ];
    const uid: Record<string, string> = {};
    for (const u of users) {
      const [r] = await tx`
        insert into users (login, full_name, email, password_hash, role_id, all_sites)
        values (${u.login}, ${u.name}, ${u.login + "@exemple.local"}, ${pw}, ${roles[u.role]}, ${u.all})
        returning id`;
      uid[u.login] = r.id;
      if (!u.all) await tx`insert into user_sites (user_id, site_id) values (${r.id}, ${site.id})`;
    }

    const tech: Record<string, string> = {};
    for (const [login, cost] of [["kbenali", 4800], ["jroux", 4500]] as const) {
      const [t] = await tx`
        insert into technicians (user_id, site_id, full_name, team, hourly_cost_cents)
        values (${uid[login]}, ${site.id}, ${users.find((u) => u.login === login)!.name}, 'Équipe jour', ${cost}) returning id`;
      tech[login] = t.id;
    }
    const [ext] = await tx`insert into technicians (site_id, full_name, team, hourly_cost_cents) values (${site.id}, 'Marc Lefèvre', 'Équipe nuit', 4800) returning id`;
    tech.mlefevre = ext.id;

    // Familles
    const fam: Record<string, string> = {};
    for (const [code, name] of [
      ["POMPE", "Pompes"], ["CONV", "Convoyeurs"], ["COMP", "Compresseurs"], ["MALAX", "Malaxeurs"],
      ["VENT", "Ventilation"], ["ELEC", "Électricité"], ["SECU", "Sécurité incendie"], ["BAT", "Bâtiment"],
    ]) {
      const [f] = await tx`insert into equipment_families (code, name) values (${code}, ${name}) returning id`;
      fam[code] = f.id;
    }

    // Emplacements
    const loc = async (code: string, name: string, kind: string, parent?: string, s = site.id) => {
      const [l] = await tx`insert into locations (site_id, parent_id, code, name, kind) values (${s}, ${parent ?? null}, ${code}, ${name}, ${kind}) returning id`;
      return l.id as string;
    };
    const batA = await loc("BAT-A", "Bâtiment A — Production", "building");
    const l1 = await loc("L1", "Ligne 1 — Conditionnement", "line", batA);
    const l2 = await loc("L2", "Ligne 2 — Mélange", "line", batA);
    const batB = await loc("BAT-B", "Bâtiment B — Utilités", "building");
    const chauf = await loc("LOC-TECH", "Local technique", "zone", batB);
    const quai = await loc("QUAI", "Quai d'expédition", "zone", batB);
    const dep = await loc("HALL", "Hall de stockage", "zone", undefined, site2.id);

    const eq: Record<string, string> = {};
    const equipments: [string, string, string, string, string, number, string?, string?][] = [
      ["MLX-002", "Malaxeur principal", "MALAX", l2, "Mixtech", 1, "MX-800", "MX8-2019-114"],
      ["PMP-012", "Pompe de relevage", "POMPE", l2, "Hydrafor", 2, "PR-40", "SN-48213-B"],
      ["PMP-013", "Pompe doseuse", "POMPE", l2, "Hydrafor", 2, "PD-12"],
      ["CNV-204", "Convoyeur à bande sortie mélangeur", "CONV", l2, "Transbelt", 2],
      ["CNV-101", "Convoyeur d'alimentation ligne 1", "CONV", l1, "Transbelt", 2],
      ["ENS-101", "Ensacheuse automatique", "CONV", l1, "Packline", 1, "EA-300"],
      ["FIL-101", "Filmeuse de palettes", "CONV", l1, "Packline", 3],
      ["CMP-001", "Compresseur d'air n°1", "COMP", chauf, "Airvis", 1, "AV-55", "AV55-77812"],
      ["CMP-002", "Compresseur d'air n°2 (secours)", "COMP", chauf, "Airvis", 2, "AV-55"],
      ["VNT-031", "Centrale de traitement d'air", "VENT", chauf, "Climaflux", 3],
      ["TGBT-01", "Tableau général basse tension", "ELEC", chauf, "Electrion", 1],
      ["EXT-B", "Extincteurs bâtiment B", "SECU", batB, undefined as unknown as string, 2],
      ["PRT-Q1", "Porte sectionnelle quai 1", "BAT", quai, "Portalis", 3],
      ["CHR-01", "Chariot élévateur électrique", "CONV", dep, "Liftor", 2, "LE-25"],
    ];
    for (const [code, name, f, location, manu, crit, model, serial] of equipments) {
      const s = location === dep ? site2.id : site.id;
      const [e] = await tx`
        insert into equipment (site_id, location_id, family_id, code, name, manufacturer, model, serial_number,
                               criticality, commissioned_on, purchase_value_cents, created_by)
        values (${s}, ${location}, ${fam[f]}, ${code}, ${name}, ${manu ?? null}, ${model ?? null}, ${serial ?? null},
                ${crit}, ${"2019-0" + (1 + (code.length % 9)) + "-15"}, ${(code.length * 1300 + 4000) * 100}, ${uid.admin})
        returning id`;
      eq[code] = e.id;
    }
    // Sous-équipement (arbre fonctionnel)
    const [moteur] = await tx`
      insert into equipment (site_id, location_id, parent_id, family_id, code, name, manufacturer, criticality)
      values (${site.id}, ${l2}, ${eq["MLX-002"]}, ${fam.ELEC}, 'MOT-MLX-002', 'Moteur du malaxeur 45 kW', 'Motorix', 1) returning id`;
    eq["MOT-MLX-002"] = moteur.id;
    await tx`update equipment set status = 'stopped' where id = ${eq["PMP-012"]}`;

    // Historique : BT clôturés (correctif et préventif) avec temps
    type Hist = [string, string, string, number, number, number, string, string?];
    const history: Hist[] = [
      ["MLX-002", "corrective", "Bruit anormal sur le réducteur", 62, 180, 120, "kbenali", "Roulement côté sortie usé, remplacé. Graissage effectué."],
      ["MLX-002", "corrective", "Arrêt d'urgence intempestif", 31, 60, 45, "jroux", "Contact du bouton d'arrêt oxydé, nettoyé et resserré."],
      ["MLX-002", "preventive", "Vidange du réducteur (semestrielle)", 20, 90, 0, "kbenali", "Huile remplacée, niveau OK, pas de limaille."],
      ["MLX-002", "corrective", "Fuite d'huile au joint d'arbre", 9, 150, 90, "kbenali", "Joint à lèvre remplacé."],
      ["CMP-001", "preventive", "Remplacement du filtre à air", 40, 30, 0, "jroux", "Filtre remplacé."],
      ["CMP-001", "corrective", "Pression insuffisante en sortie", 15, 120, 60, "mlefevre", "Clapet anti-retour bloqué, démonté et nettoyé."],
      ["ENS-101", "corrective", "Mauvaise soudure des sacs", 12, 75, 40, "jroux", "Résistance de soudure remplacée, réglage de la température."],
      ["CNV-204", "preventive", "Contrôle tension et alignement de la bande", 7, 45, 0, "kbenali", "Tension corrigée."],
      ["EXT-B", "regulatory", "Vérification annuelle des extincteurs", 25, 240, 0, "jroux", "12 extincteurs contrôlés, 1 remplacé."],
      ["TGBT-01", "regulatory", "Contrôle thermographique annuel", 45, 120, 0, "mlefevre", "Aucun point chaud détecté."],
    ];
    for (const [code, type, title, ago, mins, downtime, who, report] of history) {
      const start = daysAgo(ago, 8);
      const end = new Date(start.getTime() + mins * 60000);
      const cost = who === "jroux" ? 4500 : 4800;
      const [wo] = await tx`
        insert into work_orders (site_id, equipment_id, wo_type, title, priority, status, planned_start, planned_minutes,
          assigned_technician_id, started_at, finished_at, closed_at, closed_by, report, downtime_minutes,
          labor_cost_cents, created_by, created_at)
        values (${site.id}, ${eq[code]}, ${type}, ${title}, ${type === "corrective" ? 2 : 3}, 'closed', ${start}, ${mins},
          ${tech[who]}, ${start}, ${end}, ${end}, ${uid.cmartin}, ${report ?? null}, ${downtime || null},
          ${Math.round((mins / 60) * cost)}, ${uid.cmartin}, ${daysAgo(ago + 1)})
        returning id`;
      await tx`insert into work_order_labor (work_order_id, technician_id, kind, started_at, ended_at, minutes, hourly_cost_cents)
               values (${wo.id}, ${tech[who]}, 'work', ${start}, ${end}, ${mins}, ${cost})`;
    }

    // BT en cours
    const open: [string, string, string, number, string, string | null, number, number][] = [
      ["PMP-012", "corrective", "Fuite au joint de la pompe de relevage", 1, "in_progress", "kbenali", 0, 90],
      ["CNV-101", "preventive", "Graissage mensuel des paliers", 3, "planned", "jroux", -1, 45],
      ["VNT-031", "corrective", "Remplacement courroie du ventilateur", 2, "waiting_parts", "kbenali", 1, 120],
      ["CMP-002", "preventive", "Essai de démarrage du compresseur de secours", 3, "planned", null, -2, 30],
      ["PRT-Q1", "corrective", "Porte du quai 1 bloquée à mi-hauteur", 2, "draft", null, 0, 60],
      ["MLX-002", "preventive", "Contrôle de l'usure des pales du malaxeur", 3, "planned", "kbenali", 0, 360],
      ["ENS-101", "corrective", "Réglage du capteur de présence sac", 3, "draft", null, 1, 45],
      ["FIL-101", "corrective", "Remplacement du rouleau de pré-étirage", 2, "draft", null, 2, 90],
      ["PMP-013", "preventive", "Étalonnage de la pompe doseuse", 3, "draft", null, 5, 60],
      ["TGBT-01", "improvement", "Repérage et étiquetage des départs du TGBT", 4, "draft", null, 12, 240],
    ];
    for (const [code, type, title, prio, status, who, inDays, mins] of open) {
      const due = daysAgo(-inDays, 16);
      await tx`
        insert into work_orders (site_id, equipment_id, wo_type, title, priority, status, due_at, planned_start, planned_minutes,
          assigned_technician_id, started_at, created_by)
        values (${site.id}, ${eq[code]}, ${type}, ${title}, ${prio}, ${status}, ${due},
          ${status === "draft" ? null : daysAgo(-inDays, 8)}, ${mins}, ${who ? tech[who] : null},
          ${status === "in_progress" ? daysAgo(0, 7) : null}, ${uid.cmartin})`;
    }

    // Absences (pour le planning)
    const day = (n: number) => daysAgo(-n, 12).toISOString().slice(0, 10);
    for (const [who, from, to, reason] of [
      ["jroux", 1, 2, "Formation habilitation électrique"],
      ["mlefevre", 3, 7, "Congés"],
    ] as const) {
      await tx`insert into technician_absences (technician_id, starts_on, ends_on, reason) values (${tech[who]}, ${day(from)}, ${day(to)}, ${reason})`;
    }

    // Demandes d'intervention
    const reqs: [string, string, number, string, string?][] = [
      ["FIL-101", "Le film se déchire à chaque palette depuis ce matin.", 2, "new"],
      ["CNV-204", "Bruit de frottement côté moteur, la bande semble décentrée.", 3, "new"],
      ["CHR-01", "La batterie du chariot ne tient plus la charge une demi-journée.", 3, "new"],
      ["ENS-101", "Capteur de présence sac à nettoyer, fausses détections.", 4, "info_requested", "Pouvez-vous préciser à quelle cadence le défaut apparaît ?"],
      ["PRT-Q1", "Porte bloquée à mi-hauteur, impossible de charger le camion.", 1, "new"],
      ["CMP-001", "Purge automatique qui fuit en continu.", 3, "rejected", "Déjà traité dans le BT du compresseur la semaine dernière."],
    ];
    for (const [code, desc, urg, status, comment] of reqs) {
      await tx`
        insert into work_requests (site_id, equipment_id, requested_by, description, urgency, status, review_comment, reviewed_by, reviewed_at, created_at)
        values (${code === "CHR-01" ? site2.id : site.id}, ${eq[code]}, ${uid.pdurand}, ${desc}, ${urg}, ${status},
          ${comment ?? null}, ${comment ? uid.cmartin : null}, ${comment ? daysAgo(0, 7) : null}, ${daysAgo(urg % 3, 6 + urg)})`;
    }
  });
  console.log("Données de démonstration chargées. Comptes : admin, cmartin, kbenali, jroux, lfaure, pdurand — mot de passe « octopus ».");
  await sql.end();
}

main().catch(async (e) => {
  console.error(e);
  await sql.end();
  process.exit(1);
});
