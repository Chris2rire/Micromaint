-- Import de l'historique : on garde l'ancien numéro du bon de travail (GMAO précédente, tableau Excel…)
-- pour l'afficher et pour ne jamais importer deux fois le même bon.
alter table work_orders add column if not exists external_ref text;
create unique index if not exists work_orders_external_ref on work_orders (site_id, external_ref) where external_ref is not null;

-- Intervenants créés par l'import (personnes qui ne sont plus dans l'équipe) : on garde la trace de leur origine.
alter table technicians add column if not exists imported boolean not null default false;
