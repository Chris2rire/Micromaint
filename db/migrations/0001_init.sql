-- Micromaint : schéma PostgreSQL 16 (première migration)
-- Une seule entreprise par installation (serveur local). Le cloisonnement se fait par site.
-- Contrôle d'accès : vérification dans la couche de données (une fonction d'autorisation
-- par requête : profil + sites autorisés). Pas de RLS (pas de Supabase).
-- Dates : timestamptz en UTC. Montants : entiers en centimes + colonne currency.

create extension if not exists pgcrypto;   -- gen_random_uuid()
create extension if not exists pg_trgm;    -- recherche globale par similarité

-- Met à jour updated_at automatiquement
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ============================================================
-- Utilisateurs, profils, sites
-- ============================================================

create table sites (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  address text,
  timezone text not null default 'Europe/Paris',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,               -- admin, responsable, technicien, magasinier, demandeur
  -- droits : {"equipment":["read","create","update","delete"], "work_orders":[...], ...}
  permissions jsonb not null default '{}',
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table users (
  id uuid primary key default gen_random_uuid(),
  login text not null unique,
  full_name text not null,
  email text,
  password_hash text,                       -- null si connexion LDAP uniquement
  role_id uuid not null references roles(id) on delete restrict,
  all_sites boolean not null default false,
  locale text not null default 'fr',
  active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on users (role_id);

create table user_sites (
  user_id uuid not null references users(id) on delete cascade,
  site_id uuid not null references sites(id) on delete cascade,
  primary key (user_id, site_id)
);
create index on user_sites (site_id);

create table sessions (
  id text primary key,                      -- jeton aléatoire (hash SHA-256 stocké)
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index on sessions (user_id);
create index on sessions (expires_at);

-- ============================================================
-- Patrimoine
-- ============================================================

create table locations (                    -- arbre géographique : bâtiment, zone, ligne...
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references sites(id) on delete restrict,
  parent_id uuid references locations(id) on delete restrict,
  code text not null,
  name text not null,
  kind text not null default 'zone' check (kind in ('building','floor','zone','line','other')),
  path text not null default '',           -- chemin matérialisé "codeA/codeB" pour l'affichage
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, code),
  check (parent_id is distinct from id)
);
create index on locations (site_id);
create index on locations (parent_id);

create table equipment_families (           -- familles (sert aussi à l'arbre de défaillances)
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references equipment_families(id) on delete restrict,
  code text not null unique,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on equipment_families (parent_id);

create table equipment (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references sites(id) on delete restrict,
  location_id uuid references locations(id) on delete set null,
  parent_id uuid references equipment(id) on delete set null,   -- arbre fonctionnel
  family_id uuid references equipment_families(id) on delete set null,
  code text not null,
  name text not null,
  manufacturer text,
  model text,
  serial_number text,
  commissioned_on date,
  criticality smallint not null default 2 check (criticality between 1 and 4),
  status text not null default 'active' check (status in ('active','stopped','scrapped')),
  purchase_value_cents bigint check (purchase_value_cents >= 0),
  currency char(3) not null default 'EUR',
  depreciation_months integer check (depreciation_months > 0),
  qr_token text not null unique default encode(gen_random_bytes(9), 'base64'),
  custom_fields jsonb not null default '{}',
  notes text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, code),
  check (parent_id is distinct from id)
);
create index on equipment (site_id, status);
create index on equipment (location_id);
create index on equipment (parent_id);
create index on equipment (family_id);
create index on equipment using gin ((code || ' ' || name) gin_trgm_ops);

create table equipment_moves (              -- traçabilité des déplacements
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references equipment(id) on delete cascade,
  from_location_id uuid references locations(id) on delete set null,
  to_location_id uuid references locations(id) on delete set null,
  moved_at timestamptz not null default now(),
  moved_by uuid references users(id) on delete set null,
  comment text
);
create index on equipment_moves (equipment_id, moved_at desc);

create table meters (                       -- compteurs (cumulés) et mesures (instantanées)
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references equipment(id) on delete cascade,
  name text not null,
  unit text not null,                       -- h, km, cycles, °C, bar...
  kind text not null check (kind in ('counter','measure')),
  min_threshold numeric,
  max_threshold numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on meters (equipment_id);

create table meter_readings (
  id uuid primary key default gen_random_uuid(),
  meter_id uuid not null references meters(id) on delete cascade,
  value numeric not null,
  read_at timestamptz not null default now(),
  is_reset boolean not null default false,  -- compteur remis à zéro (autorise une baisse)
  read_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on meter_readings (meter_id, read_at desc);

-- ============================================================
-- Référentiels d'intervention et diagnostic
-- ============================================================

create table failure_codes (                -- arbre de défaillances : symptôme → cause → remède
  id uuid primary key default gen_random_uuid(),
  family_id uuid references equipment_families(id) on delete cascade,
  kind text not null check (kind in ('symptom','cause','remedy')),
  parent_id uuid references failure_codes(id) on delete cascade,
  label text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on failure_codes (family_id, kind);
create index on failure_codes (parent_id);

create table skills (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table technicians (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references users(id) on delete set null,
  site_id uuid not null references sites(id) on delete restrict,
  full_name text not null,
  team text,
  hourly_cost_cents integer not null default 0 check (hourly_cost_cents >= 0),
  currency char(3) not null default 'EUR',
  daily_capacity_minutes integer not null default 420 check (daily_capacity_minutes between 0 and 1440),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on technicians (site_id, active);

create table technician_skills (
  technician_id uuid not null references technicians(id) on delete cascade,
  skill_id uuid not null references skills(id) on delete cascade,
  level smallint not null default 1 check (level between 1 and 4),
  primary key (technician_id, skill_id)
);
create index on technician_skills (skill_id);

create table certifications (               -- habilitations (électrique, CACES...)
  id uuid primary key default gen_random_uuid(),
  technician_id uuid not null references technicians(id) on delete cascade,
  kind text not null,
  obtained_on date,
  expires_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on certifications (technician_id);
create index on certifications (expires_on);

create table technician_absences (
  id uuid primary key default gen_random_uuid(),
  technician_id uuid not null references technicians(id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  reason text,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index on technician_absences (technician_id, starts_on);

-- ============================================================
-- Gammes opératoires
-- ============================================================

create table task_lists (                   -- gammes
  id uuid primary key default gen_random_uuid(),
  family_id uuid references equipment_families(id) on delete set null,
  name text not null,
  description text,
  safety_notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on task_lists (family_id);

create table task_list_steps (
  id uuid primary key default gen_random_uuid(),
  task_list_id uuid not null references task_lists(id) on delete cascade,
  position integer not null,
  label text not null,
  duration_minutes integer not null default 0 check (duration_minutes >= 0),
  skill_id uuid references skills(id) on delete set null,
  unique (task_list_id, position) deferrable initially deferred
);

-- ============================================================
-- Stock
-- ============================================================

create table stores (                       -- magasins
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references sites(id) on delete restrict,
  code text not null,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, code)
);
create index on stores (site_id);

create table parts (                        -- articles / pièces détachées
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  name text not null,
  unit text not null default 'u',
  avg_cost_cents bigint not null default 0 check (avg_cost_cents >= 0),  -- CMUP
  currency char(3) not null default 'EUR',
  is_critical boolean not null default false,
  is_stocked boolean not null default true,
  barcode text unique,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on parts using gin ((reference || ' ' || name) gin_trgm_ops);

create table part_stock (                   -- stock d'un article dans un magasin
  part_id uuid not null references parts(id) on delete restrict,
  store_id uuid not null references stores(id) on delete restrict,
  quantity numeric(14,3) not null default 0 check (quantity >= 0),
  bin text,                                 -- emplacement de rangement
  min_quantity numeric(14,3) not null default 0 check (min_quantity >= 0),
  reorder_quantity numeric(14,3) not null default 0 check (reorder_quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (part_id, store_id)
);
create index on part_stock (store_id);
-- articles sous le seuil (réappro, alertes)
create index part_stock_below_min on part_stock (store_id) where quantity <= min_quantity;

create table equipment_parts (              -- nomenclature : pièces associées à un équipement
  equipment_id uuid not null references equipment(id) on delete cascade,
  part_id uuid not null references parts(id) on delete cascade,
  quantity numeric(14,3) not null default 1,
  primary key (equipment_id, part_id)
);
create index on equipment_parts (part_id);

-- ============================================================
-- Fournisseurs, contrats, achats
-- ============================================================

create table suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'supplier' check (kind in ('supplier','subcontractor','both')),
  contact_name text,
  email text,
  phone text,
  address text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table part_suppliers (
  part_id uuid not null references parts(id) on delete cascade,
  supplier_id uuid not null references suppliers(id) on delete cascade,
  supplier_ref text,
  price_cents bigint check (price_cents >= 0),
  currency char(3) not null default 'EUR',
  lead_time_days integer check (lead_time_days >= 0),
  is_preferred boolean not null default false,
  primary key (part_id, supplier_id)
);
create index on part_suppliers (supplier_id);

create table contracts (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers(id) on delete restrict,
  kind text not null check (kind in ('warranty','service','subcontracting')),
  reference text,
  starts_on date not null,
  ends_on date not null,
  amount_cents bigint check (amount_cents >= 0),
  currency char(3) not null default 'EUR',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index on contracts (supplier_id);
create index on contracts (ends_on);

create table contract_equipment (
  contract_id uuid not null references contracts(id) on delete cascade,
  equipment_id uuid not null references equipment(id) on delete cascade,
  primary key (contract_id, equipment_id)
);
create index on contract_equipment (equipment_id);

create table purchase_requests (            -- demandes d'achat (DA)
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  site_id uuid not null references sites(id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft','submitted','approved','rejected','ordered','cancelled')),
  requested_by uuid references users(id) on delete set null,
  work_order_id uuid,                       -- FK ajoutée plus bas
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on purchase_requests (site_id, status);

create table purchase_request_lines (
  id uuid primary key default gen_random_uuid(),
  purchase_request_id uuid not null references purchase_requests(id) on delete cascade,
  part_id uuid references parts(id) on delete restrict,   -- null = article libre
  description text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  store_id uuid references stores(id) on delete set null
);
create index on purchase_request_lines (purchase_request_id);
create index on purchase_request_lines (part_id);

create table purchase_orders (              -- commandes
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  supplier_id uuid not null references suppliers(id) on delete restrict,
  site_id uuid not null references sites(id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft','sent','partially_received','received','cancelled')),
  ordered_at timestamptz,
  currency char(3) not null default 'EUR',
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on purchase_orders (supplier_id);
create index on purchase_orders (site_id, status);

create table purchase_order_lines (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references purchase_orders(id) on delete cascade,
  purchase_request_line_id uuid references purchase_request_lines(id) on delete set null,
  part_id uuid references parts(id) on delete restrict,
  description text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  quantity_received numeric(14,3) not null default 0 check (quantity_received >= 0),
  unit_price_cents bigint not null default 0 check (unit_price_cents >= 0),
  store_id uuid references stores(id) on delete set null
);
create index on purchase_order_lines (purchase_order_id);
create index on purchase_order_lines (part_id);

create table receipts (                     -- réceptions
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references purchase_orders(id) on delete restrict,
  received_at timestamptz not null default now(),
  received_by uuid references users(id) on delete set null,
  delivery_note text
);
create index on receipts (purchase_order_id);

create table receipt_lines (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references receipts(id) on delete cascade,
  purchase_order_line_id uuid not null references purchase_order_lines(id) on delete restrict,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price_cents bigint not null check (unit_price_cents >= 0)
);
create index on receipt_lines (receipt_id);
create index on receipt_lines (purchase_order_line_id);

-- ============================================================
-- Préventif
-- ============================================================

create table preventive_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  equipment_id uuid not null references equipment(id) on delete cascade,
  task_list_id uuid references task_lists(id) on delete set null,
  trigger_kind text not null check (trigger_kind in ('calendar','counter','measure')),
  -- calendrier
  interval_value integer check (interval_value > 0),
  interval_unit text check (interval_unit in ('day','week','month','year')),
  -- compteur : tous les N unités ; mesure : quand la valeur sort de [min,max]
  meter_id uuid references meters(id) on delete restrict,
  counter_step numeric check (counter_step > 0),
  last_counter_value numeric,
  -- recalcul de la prochaine échéance : depuis la date prévue ou depuis la clôture réelle
  reschedule_from text not null default 'due_date' check (reschedule_from in ('due_date','completion')),
  next_due_at timestamptz,
  lead_days integer not null default 0 check (lead_days >= 0),   -- générer le BT N jours avant
  estimated_minutes integer not null default 0 check (estimated_minutes >= 0),
  default_technician_id uuid references technicians(id) on delete set null,
  priority smallint not null default 3 check (priority between 1 and 4),
  wo_type text not null default 'preventive' check (wo_type in ('preventive','regulatory')),
  status text not null default 'active' check (status in ('draft','active','suspended')),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (trigger_kind <> 'calendar' or (interval_value is not null and interval_unit is not null)),
  check (trigger_kind <> 'counter' or (meter_id is not null and counter_step is not null)),
  check (trigger_kind <> 'measure' or meter_id is not null)
);
create index on preventive_plans (equipment_id);
create index on preventive_plans (meter_id);
create index on preventive_plans (status, next_due_at);

create table preventive_plan_parts (
  plan_id uuid not null references preventive_plans(id) on delete cascade,
  part_id uuid not null references parts(id) on delete restrict,
  quantity numeric(14,3) not null check (quantity > 0),
  primary key (plan_id, part_id)
);
create index on preventive_plan_parts (part_id);

-- ============================================================
-- Demandes d'intervention et bons de travail
-- ============================================================

create sequence work_request_seq;
create sequence work_order_seq;

create table work_orders (                  -- bons de travail (BT)
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('BT-' || lpad(nextval('work_order_seq')::text, 6, '0')),
  site_id uuid not null references sites(id) on delete restrict,
  equipment_id uuid references equipment(id) on delete restrict,
  location_id uuid references locations(id) on delete set null,
  wo_type text not null check (wo_type in ('corrective','preventive','regulatory','improvement')),
  title text not null,
  description text,
  priority smallint not null default 3 check (priority between 1 and 4),   -- 1 = urgent
  status text not null default 'draft'
    check (status in ('draft','planned','in_progress','waiting_parts','done','closed','cancelled')),
  preventive_plan_id uuid references preventive_plans(id) on delete set null,
  due_at timestamptz,                       -- échéance (pour le préventif : l'échéance du plan)
  planned_start timestamptz,
  planned_minutes integer not null default 0 check (planned_minutes >= 0),
  assigned_technician_id uuid references technicians(id) on delete set null,
  started_at timestamptz,
  finished_at timestamptz,
  closed_at timestamptz,
  closed_by uuid references users(id) on delete set null,
  report text,                              -- compte rendu
  symptom_id uuid references failure_codes(id) on delete set null,
  cause_id uuid references failure_codes(id) on delete set null,
  remedy_id uuid references failure_codes(id) on delete set null,
  downtime_minutes integer check (downtime_minutes >= 0),   -- arrêt de production
  -- coûts figés à la clôture
  labor_cost_cents bigint not null default 0,
  parts_cost_cents bigint not null default 0,
  subcontract_cost_cents bigint not null default 0,
  currency char(3) not null default 'EUR',
  signature_path text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (equipment_id is not null or location_id is not null),
  check (finished_at is null or started_at is null or finished_at >= started_at)
);
create index on work_orders (site_id, status);
create index on work_orders (equipment_id, created_at desc);
create index on work_orders (assigned_technician_id, planned_start);
create index on work_orders (preventive_plan_id);
create index on work_orders (due_at) where status not in ('closed','cancelled');
create index on work_orders using gin ((number || ' ' || title) gin_trgm_ops);
-- Le moteur préventif ne crée jamais deux BT pour la même échéance d'un plan
create unique index work_orders_one_per_due
  on work_orders (preventive_plan_id, due_at) where preventive_plan_id is not null;

create table work_requests (                -- demandes d'intervention (DI)
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('DI-' || lpad(nextval('work_request_seq')::text, 6, '0')),
  site_id uuid not null references sites(id) on delete restrict,
  equipment_id uuid references equipment(id) on delete set null,
  location_id uuid references locations(id) on delete set null,
  requested_by uuid not null references users(id) on delete restrict,
  symptom_id uuid references failure_codes(id) on delete set null,
  description text not null,
  urgency smallint not null default 3 check (urgency between 1 and 4),
  status text not null default 'new'
    check (status in ('new','info_requested','accepted','rejected','converted','cancelled')),
  review_comment text,                      -- motif de refus ou complément demandé
  reviewed_by uuid references users(id) on delete set null,
  reviewed_at timestamptz,
  work_order_id uuid references work_orders(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (equipment_id is not null or location_id is not null),
  check (status <> 'rejected' or review_comment is not null),
  check (status <> 'converted' or work_order_id is not null)
);
create index on work_requests (site_id, status, created_at desc);
create index on work_requests (requested_by, created_at desc);
create index on work_requests (equipment_id);
create index on work_requests (work_order_id);

alter table purchase_requests
  add constraint purchase_requests_work_order_fk
  foreign key (work_order_id) references work_orders(id) on delete set null;
create index on purchase_requests (work_order_id);

create table work_order_steps (             -- opérations (copiées de la gamme)
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_orders(id) on delete cascade,
  position integer not null,
  label text not null,
  duration_minutes integer not null default 0,
  done boolean not null default false,
  done_by uuid references users(id) on delete set null,
  done_at timestamptz,
  comment text
);
create index on work_order_steps (work_order_id, position);

create table work_order_labor (             -- temps passés
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_orders(id) on delete cascade,
  technician_id uuid not null references technicians(id) on delete restrict,
  kind text not null default 'work' check (kind in ('work','travel')),
  started_at timestamptz not null,
  ended_at timestamptz,
  minutes integer check (minutes >= 0),     -- calculé à l'arrêt ou saisi
  hourly_cost_cents integer not null,       -- figé au moment de la saisie
  comment text,
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at)
);
create index on work_order_labor (work_order_id);
create index on work_order_labor (technician_id, started_at);
-- un technicien n'a qu'un chronomètre ouvert à la fois
create unique index one_open_timer_per_tech on work_order_labor (technician_id) where ended_at is null;

create table work_order_subcontracts (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_orders(id) on delete cascade,
  supplier_id uuid not null references suppliers(id) on delete restrict,
  description text not null,
  amount_cents bigint not null check (amount_cents >= 0),
  currency char(3) not null default 'EUR',
  created_at timestamptz not null default now()
);
create index on work_order_subcontracts (work_order_id);
create index on work_order_subcontracts (supplier_id);

-- ============================================================
-- Mouvements de stock (journal immuable : le stock = somme des mouvements)
-- ============================================================

create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  part_id uuid not null references parts(id) on delete restrict,
  store_id uuid not null references stores(id) on delete restrict,
  kind text not null check (kind in ('in','out','transfer_in','transfer_out','adjustment','return')),
  quantity numeric(14,3) not null check (quantity <> 0),   -- signé : + entrée, − sortie
  unit_cost_cents bigint not null default 0 check (unit_cost_cents >= 0),
  work_order_id uuid references work_orders(id) on delete restrict,
  receipt_line_id uuid references receipt_lines(id) on delete restrict,
  inventory_id uuid,                        -- FK ajoutée plus bas
  transfer_group uuid,                      -- relie les deux lignes d'un transfert
  comment text,
  moved_by uuid references users(id) on delete set null,
  moved_at timestamptz not null default now(),
  check (kind not in ('in','transfer_in','return') or quantity > 0),
  check (kind not in ('out','transfer_out') or quantity < 0)
);
create index on stock_movements (part_id, store_id, moved_at desc);
create index on stock_movements (work_order_id);
create index on stock_movements (receipt_line_id);
create index on stock_movements (transfer_group);

create table inventories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete restrict,
  status text not null default 'counting' check (status in ('counting','validated','cancelled')),
  started_by uuid references users(id) on delete set null,
  started_at timestamptz not null default now(),
  validated_by uuid references users(id) on delete set null,
  validated_at timestamptz
);
create index on inventories (store_id, status);
-- un seul inventaire en cours par magasin
create unique index one_open_inventory_per_store on inventories (store_id) where status = 'counting';

create table inventory_lines (
  inventory_id uuid not null references inventories(id) on delete cascade,
  part_id uuid not null references parts(id) on delete restrict,
  expected_quantity numeric(14,3) not null,
  counted_quantity numeric(14,3) check (counted_quantity >= 0),
  primary key (inventory_id, part_id)
);
create index on inventory_lines (part_id);

alter table stock_movements
  add constraint stock_movements_inventory_fk
  foreign key (inventory_id) references inventories(id) on delete restrict;
create index on stock_movements (inventory_id);

-- ============================================================
-- Documents, tableau de bord, journal
-- ============================================================

create table attachments (                  -- fichiers stockés sur le disque du serveur
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in
    ('equipment','work_request','work_order','part','contract','supplier','task_list')),
  entity_id uuid not null,
  file_name text not null,
  storage_path text not null unique,        -- chemin relatif dans /data/files
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 26214400),  -- 25 Mo
  thumbnail_path text,
  uploaded_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on attachments (entity_type, entity_id);

create table dashboard_layouts (
  user_id uuid primary key references users(id) on delete cascade,
  layout jsonb not null default '[]',       -- [{widget:"wo_today", x:0, y:0, w:4, h:3}, ...]
  favorites jsonb not null default '[]',
  updated_at timestamptz not null default now()
);

create table saved_filters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  screen text not null,                     -- 'S06', 'S10', ...
  name text not null,
  filters jsonb not null,
  created_at timestamptz not null default now()
);
create index on saved_filters (user_id, screen);

create table audit_log (
  id bigint generated always as identity primary key,
  entity_type text not null,
  entity_id uuid not null,
  action text not null,                     -- create, update, delete, status:<old>-><new>
  changes jsonb,
  user_id uuid references users(id) on delete set null,
  at timestamptz not null default now()
);
create index on audit_log (entity_type, entity_id, at desc);
create index on audit_log (user_id, at desc);

create table settings (                     -- paramètres de l'installation (SMTP, LDAP, logo...)
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table job_runs (                     -- traces des tâches planifiées
  id bigint generated always as identity primary key,
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  details jsonb
);
create index on job_runs (job, started_at desc);

-- ============================================================
-- Déclencheurs updated_at
-- ============================================================

do $$
declare t text;
begin
  for t in select table_name from information_schema.columns
           where table_schema = 'public' and column_name = 'updated_at'
             and table_name not in ('part_stock','dashboard_layouts','settings')
  loop
    execute format('create trigger %I_updated_at before update on %I
                    for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- ============================================================
-- Vues pour les indicateurs
-- ============================================================

-- Coût total par BT clôturé
create view work_order_costs as
select wo.id, wo.site_id, wo.equipment_id, wo.wo_type, wo.closed_at,
       wo.labor_cost_cents + wo.parts_cost_cents + wo.subcontract_cost_cents as total_cost_cents,
       wo.currency, wo.downtime_minutes,
       extract(epoch from (wo.finished_at - wo.started_at)) / 60 as repair_minutes
from work_orders wo
where wo.status = 'closed';

-- Pannes (correctif clôturé) par équipement, base du MTBF / MTTR
create view equipment_failures as
select equipment_id, site_id, started_at, finished_at, downtime_minutes
from work_orders
where wo_type = 'corrective' and status = 'closed' and equipment_id is not null;

-- ============================================================
-- Données de départ
-- ============================================================

insert into roles (name, is_system, permissions) values
 ('admin', true, '{"*":["read","create","update","delete"]}'),
 ('responsable', true, '{"equipment":["read","create","update"],"work_requests":["read","create","update"],"work_orders":["read","create","update"],"preventive":["read","create","update"],"planning":["read","update"],"stock":["read"],"purchasing":["read","create","update"],"analytics":["read"],"technicians":["read","create","update"]}'),
 ('technicien', true, '{"equipment":["read"],"work_requests":["read","create"],"work_orders":["read","update"],"preventive":["read"],"meters":["read","create"],"stock":["read","create"],"analytics":["read"]}'),
 ('magasinier', true, '{"equipment":["read"],"stock":["read","create","update"],"purchasing":["read","create","update"],"work_orders":["read"]}'),
 ('demandeur', true, '{"work_requests":["create","read_own"]}');
