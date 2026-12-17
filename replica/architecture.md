# Architecture : Micromaint (reconstruction des fonctions principales de DIMO Maint)

Source : `replica/recon.md` (30 écrans S01–S30, 11 parcours F01–F11) et
`replica/features.csv` (78 lignes).
Cible : **une installation locale**. Un serveur sur le réseau de l'entreprise, une
seule entreprise, un ou plusieurs sites, et une interface web utilisée depuis un
PC ou une tablette. Rien n'est hébergé dans le cloud.

## Stack

| couche | choix | pourquoi |
| --- | --- | --- |
| application web | **Next.js 16 (App Router) + TypeScript + React 19.3**, mode `standalone` | Interface et serveur dans un seul projet et un seul langage. Fonctionne sans Vercel (`node server.js`). Passé de 15.5 à 16.5 pendant la construction, pour corriger un défaut de rafraîchissement après les actions serveur (voir `build-log.md`). |
| interface | **Tailwind CSS** + jetons de `/replica-design`, composants **shadcn/ui** (Radix) | Composants accessibles (modales, listes, onglets) dont on possède le code. Pas de licence. |
| tableaux | **TanStack Table** | Tri, filtres, pagination côté serveur, colonnes configurables (S06, S10, S18…). |
| planning | grille maison + **dnd-kit** | Le glisser-déposer par intervenant et par jour (S12). Les calendriers « ressources » prêts à l'emploi sont payants. |
| graphiques | **Recharts** | Courbes de mesures (S16) et indicateurs (S27). |
| base de données | **PostgreSQL 16** | Une seule base. Contraintes fortes (unicité du préventif, stock jamais négatif), recherche `pg_trgm`, sauvegarde simple avec `pg_dump`. |
| accès aux données | **SQL direct avec le client `postgres`** (requêtes paramétrées, dans `lib/data/`) + migrations SQL numérotées (`db/migrations`, `scripts/migrate.mjs`) | Choix revu à la construction : le schéma existait déjà en SQL, et le SQL écrit à la main reste plus lisible qu'une couche ORM pour ces requêtes (droits par site, transactions avec verrous). Le typage se fait dans les fonctions de `lib/data/`. |
| authentification | **sessions maison** : mot de passe haché en **argon2id**, cookie `httpOnly` + table `sessions` ; **LDAP / Active Directory** en option (`ldapts`) | Pas de service externe. Comptes locaux par défaut, annuaire de l'entreprise si besoin. |
| autorisations | **vérification dans la couche de données** : `can(user, module, action, siteId)` appelée par chaque requête | Pas de RLS. Un seul endroit à tester. Le filtre par site est ajouté automatiquement aux requêtes. |
| paiements | **aucun** | Outil interne. |
| e-mail | **Nodemailer** sur le serveur SMTP de l'entreprise (optionnel) | Notifications aux demandeurs et alertes. Désactivé si non configuré. |
| tâches planifiées | **processus « worker »** du même code (`node-cron`), verrou `pg_advisory_lock` | Génération du préventif, alertes, purge des sessions, sauvegardes. Pas de service cloud. |
| fichiers | **disque du serveur** (volume `/data/files`), miniatures avec **sharp** | Photos et documents. Taille limitée à 25 Mo, images compressées à l'envoi. |
| PDF et QR | **@react-pdf/renderer**, **qrcode** | Impression des BT et des étiquettes (S30). |
| installation | **Docker Compose** : `app`, `db`, `caddy`, `backup` (le `worker` arrivera avec le préventif) ; serveur cible **PIE-MAINT** | Une commande pour installer ou mettre à jour, sous Linux ou sous Windows (Docker Desktop + WSL2). Caddy sert l'application en HTTPS sur le réseau local. |
| sauvegarde | `pg_dump` chaque nuit + copie de `/data/files`, conservation 30 jours | Indispensable en local : personne d'autre ne sauvegarde. |
| tests | **Vitest** (logique : préventif, stock, coûts) + **Playwright** (parcours) | Utilisés par `/replica-test`. |

Une base, une application, un worker. Pas de microservices.

Sans Docker, on peut aussi installer Node 22 et PostgreSQL 16 directement sur le
serveur et lancer l'application comme service Windows ou `systemd`. La procédure
sera documentée, mais Docker reste la voie recommandée.

### Organisation du code

```
micromaint/
  app/                      pages (App Router) et routes API /api/*
    (auth)/login            S01
    (app)/                  écrans connectés S02–S30
    demande/                portail demandeur S08 (mise en page allégée)
    api/                    routes REST (voir plus bas)
  lib/
    db/                     schéma Drizzle, connexion, migrations
    auth/                   sessions, argon2, LDAP, can()
    domain/                 logique métier testée : preventive.ts, stock.ts, costs.ts, kpi.ts
    files/                  stockage, miniatures
    pdf/                    BT, étiquettes
  worker/                   tâches planifiées
  docker/                   Dockerfile, compose.yml, Caddyfile, backup.sh
  replica/                  dossier de travail du clone (non livré)
```

## Schéma

Tables : **49**. Le SQL complet est dans `replica/schema.sql`. Il a été chargé et
testé sur PostgreSQL 16 : les contraintes ci-dessous rejettent bien les cas
interdits.

Accès : **vérifications dans la couche de données**. Pas de colonne `org_id`, car il
n'y a qu'une entreprise par installation. Le cloisonnement se fait par `site_id`
(table `user_sites`, ou `users.all_sites`).

| domaine | tables |
| --- | --- |
| utilisateurs | `sites`, `roles`, `users`, `user_sites`, `sessions` |
| patrimoine | `locations`, `equipment_families`, `equipment`, `equipment_moves`, `meters`, `meter_readings` |
| référentiels | `failure_codes` (symptôme / cause / remède), `skills` |
| ressources | `technicians`, `technician_skills`, `certifications`, `technician_absences` |
| gammes et préventif | `task_lists`, `task_list_steps`, `preventive_plans`, `preventive_plan_parts` |
| interventions | `work_requests` (DI), `work_orders` (BT), `work_order_steps`, `work_order_labor`, `work_order_subcontracts` |
| stock | `stores`, `parts`, `part_stock`, `equipment_parts`, `stock_movements`, `inventories`, `inventory_lines` |
| achats | `suppliers`, `part_suppliers`, `contracts`, `contract_equipment`, `purchase_requests`, `purchase_request_lines`, `purchase_orders`, `purchase_order_lines`, `receipts`, `receipt_lines` |
| divers | `attachments`, `dashboard_layouts`, `saved_filters`, `audit_log`, `settings`, `job_runs` |
| vues | `work_order_costs`, `equipment_failures` (base des indicateurs) |

Règles de conception appliquées partout :
- identifiants `uuid`, plus `created_at` et `updated_at` (mis à jour par déclencheur) ;
- dates en `timestamptz` (UTC) ;
- montants en centimes (`*_cents`) avec une colonne `currency` (EUR par défaut) ;
- règle `on delete` choisie pour chaque clé étrangère : `restrict` pour ce qui a un historique (équipement d'un BT, article d'un mouvement), `cascade` pour les lignes enfants, `set null` pour les liens facultatifs ;
- statuts protégés par des `check` ;
- index sur chaque clé étrangère et sur chaque colonne de tri ou de filtre.

Contraintes « dures » trouvées dans la recon et réglées en base, pas dans l'interface :

| problème | solution en base |
| --- | --- |
| le moteur préventif crée deux BT pour la même échéance | index unique `work_orders (preventive_plan_id, due_at)` |
| un stock devient négatif | `part_stock.quantity >= 0` + mise à jour dans la même transaction que le mouvement, avec `select … for update` |
| une sortie enregistrée avec une quantité positive | `check` sur le signe selon `stock_movements.kind` |
| une DI refusée sans motif, ou transformée sans BT | `check` sur `work_requests` |
| un technicien avec deux chronomètres ouverts | index unique partiel `work_order_labor (technician_id) where ended_at is null` |
| deux inventaires ouverts sur un même magasin | index unique partiel `inventories (store_id) where status = 'counting'` |
| un plan compteur sans compteur | `check` sur `preventive_plans` selon `trigger_kind` |
| un BT ou une DI sans équipement ni emplacement | `check (equipment_id is not null or location_id is not null)` |
| un coût de BT qui change après la clôture | coûts figés dans `work_orders.*_cost_cents` à la clôture ; le coût horaire est figé dans chaque ligne de temps |

## API

Note de construction : les écrans utilisent des **actions serveur** (`app/**/actions.ts`) qui appellent les mêmes fonctions de `lib/data/`. Les routes REST listées ci-dessous seront exposées sous `/api` quand une intégration externe (ERP, Power BI) en aura besoin ; aujourd'hui seule `/api/health` existe.

Routes REST sous `/api`, au format JSON. Chaque route appelle `can()`. Les pages
lisent les données directement côté serveur avec les mêmes fonctions. Les
listes acceptent toutes `?q=&status=&site=&sort=&page=&pageSize=`.

Rôles : **A** admin, **R** responsable, **T** technicien, **M** magasinier, **D** demandeur.

### Session et accueil

| méthode chemin | fait | qui | entrée | sortie | parcours |
| --- | --- | --- | --- | --- | --- |
| POST /api/auth/login | ouvre une session (local ou LDAP) | tous | login, password | utilisateur + cookie | S01 |
| POST /api/auth/logout | ferme la session | connecté | — | 204 | — |
| GET /api/me | utilisateur courant, droits, sites | connecté | — | user, permissions | toutes |
| GET /api/dashboard | données des widgets d'accueil | connecté | widgets[] | { widget: data } | S02 |
| PUT /api/dashboard/layout | enregistre la disposition et les favoris | connecté | layout, favorites | 204 | S02 |
| GET /api/search | recherche globale | connecté | q | équipements, BT, DI, articles | S29 |

### Patrimoine (F08)

| méthode chemin | fait | qui | entrée | sortie | parcours |
| --- | --- | --- | --- | --- | --- |
| GET /api/sites · POST · PATCH /:id | sites | A | code, name, timezone | site | S28 |
| GET /api/locations/tree | arbre géographique d'un site | tous sauf D | siteId | nœuds | S03 |
| POST /api/locations · PATCH /:id · DELETE /:id | emplacements | A R | site, parent, code, name, kind | emplacement | S03 |
| GET /api/equipment | liste et recherche | tous sauf D | filtres, vue (geo, fonctionnelle) | page d'équipements | S03 |
| GET /api/equipment/:id | fiche complète | tous sauf D | — | équipement + compteurs, contrats, pièces | S04 |
| POST /api/equipment · PATCH /:id | créer ou modifier ; un changement d'emplacement écrit `equipment_moves` | A R | champs équipement | équipement | S05 |
| GET /api/equipment/:id/history | BT, DI, déplacements, relevés | tous sauf D | période | chronologie | S04, F08 |
| GET /api/equipment/by-qr/:token | retrouve un équipement scanné | connecté (D compris) | — | id, code, name | S07, S20 |
| POST /api/equipment/import | import Excel ou CSV avec rapport d'erreurs | A | fichier, dryRun | lignes créées / erreurs | — |
| GET/POST/DELETE /api/equipment/:id/parts | nomenclature | A R M | partId, quantity | liste | S04 |

### Demandes d'intervention (F01, F02)

| méthode chemin | fait | qui | entrée | sortie | parcours |
| --- | --- | --- | --- | --- | --- |
| POST /api/work-requests | crée une DI | tous | equipmentId ou locationId, description, urgence, symptomId, photos | DI | F01, S07, S08 |
| GET /api/work-requests | liste ; D ne voit que les siennes | tous | filtres, mine | page de DI | S06, S08 |
| GET /api/work-requests/:id | détail + historique des statuts | auteur, R, A, T | — | DI | S09 |
| POST /api/work-requests/:id/accept | accepte | R A | comment | DI | F02 |
| POST /api/work-requests/:id/reject | refuse (motif obligatoire) | R A | comment | DI | F02 |
| POST /api/work-requests/:id/request-info | demande un complément | R A | comment | DI | F02 |
| POST /api/work-requests/:id/convert | crée le BT pré-rempli, ou rattache à un BT existant ; transaction | R A | workOrderId? , type, priorité | BT | F02 |

### Bons de travail (F03, F06)

| méthode chemin | fait | qui | entrée | sortie | parcours |
| --- | --- | --- | --- | --- | --- |
| GET /api/work-orders | liste ; « mes BT » pour T | tous sauf D | filtres, mine | page de BT | S10 |
| POST /api/work-orders | crée un BT direct (sans DI) | R A T | équipement, type, titre, priorité, gamme? | BT | S10 |
| GET /api/work-orders/:id | fiche complète | tous sauf D | — | BT + étapes, temps, pièces, sous-traitance, pièces jointes | S11 |
| PATCH /api/work-orders/:id | modifie la description, la priorité, l'échéance, l'intervenant | R A (T : compte rendu, diagnostic) | champs | BT | S11 |
| POST /api/work-orders/:id/status | transition contrôlée (machine à états ci-dessous) | R A T | to, comment | BT | F03 |
| POST /api/work-orders/:id/close | vérifie les champs obligatoires, fige les coûts, met à jour le plan préventif ; transaction | R A (T si autorisé) | report, cause, remède, arrêt, signature? | BT | F03 |
| PATCH /api/work-orders/:id/steps/:stepId | coche une opération | T R A | done, comment | étape | S11 |
| POST /api/work-orders/:id/labor/start · /stop | chronomètre | T | kind (work, travel) | ligne de temps | F03 |
| POST /api/work-orders/:id/labor | saisie manuelle des temps | T R A | technicien, début, fin ou minutes | ligne | F03 |
| POST /api/work-orders/:id/parts | sort une pièce du stock vers le BT (crée un mouvement `out`) | T R A M | partId, storeId, quantity | mouvement | F06 |
| POST /api/work-orders/:id/parts/:movementId/return | retour d'une pièce inutilisée | T R A M | quantity | mouvement | F06 |
| POST /api/work-orders/:id/subcontracts | ajoute de la sous-traitance | R A | supplier, description, montant | ligne | S11 |
| GET /api/work-orders/:id/pdf | BT imprimable | tous sauf D | — | PDF | S30 |

Machine à états d'un BT :
`draft → planned → in_progress ⇄ waiting_parts → done → closed`. On peut passer à
`cancelled` depuis tout état sauf `closed`. Un BT `closed` est en lecture seule ;
seul un admin peut le rouvrir, ce qui est tracé dans `audit_log`.

### Planning (F09)

| méthode chemin | fait | qui | entrée | sortie | parcours |
| --- | --- | --- | --- | --- | --- |
| GET /api/planning | BT planifiés, BT à planifier, charge par intervenant et par jour, absences | R A T (lecture) | site, from, to | grille + charge | S12 |
| POST /api/planning/assign | affecte ou déplace un BT (glisser-déposer) ; contrôle des absences, de la surcharge et des habilitations (avertissement, pas blocage) | R A | workOrderId, technicianId, start | BT + avertissements | F09 |

### Préventif, gammes, relevés (F04, F05)

| méthode chemin | fait | qui | entrée | sortie | parcours |
| --- | --- | --- | --- | --- | --- |
| GET /api/preventive-plans | liste, prochaines échéances, retards | R A T | filtres | page | S13 |
| POST /api/preventive-plans · PATCH /:id | crée ou modifie un plan (assistant en 5 étapes) | R A | équipement, déclenchement, périodicité, recalcul, gamme, pièces | plan | F04, S14 |
| POST /api/preventive-plans/preview | calcule les 12 prochaines échéances sans rien enregistrer | R A | plan | dates | S14 |
| POST /api/preventive-plans/:id/suspend · /resume | suspend ou reprend | R A | — | plan | S13 |
| POST /api/preventive-plans/:id/generate-now | génère le BT de la prochaine échéance tout de suite | R A | — | BT | S13 |
| GET/POST/PATCH/DELETE /api/task-lists | gammes et leurs étapes | R A | name, steps[] | gamme | S15 |
| GET /api/meters/:id/readings | historique d'un compteur (graphique) | tous sauf D | période | relevés | S16 |
| POST /api/meter-readings | un ou plusieurs relevés (tournée) ; déclenche les plans compteur et mesure ; refuse une baisse sauf `isReset` | T R A | [{meterId, value, readAt, isReset}] | relevés + BT créés | F05 |
| GET/POST/PATCH /api/failure-codes | arbre de défaillances | A R | famille, type, parent, libellé | nœud | S17 |

### Stock (F06, F10)

| méthode chemin | fait | qui | entrée | sortie | parcours |
| --- | --- | --- | --- | --- | --- |
| GET /api/parts · GET /:id | liste et fiche (stock par magasin, fournisseurs, mouvements) | tous sauf D | filtres, belowMin | page / article | S18, S19 |
| POST /api/parts · PATCH /:id | crée ou modifie un article | M A | champs | article | S19 |
| PUT /api/parts/:id/stock/:storeId | seuil, quantité de réappro, emplacement | M A | min, reorder, bin | ligne | S19 |
| POST /api/stock-movements | entrée, sortie libre, transfert (2 lignes), ajustement ; transaction ; recalcul du coût moyen sur les entrées | M A (T : sortie) | part, store, kind, qty, unitCost, toStore? | mouvement(s) | S20 |
| GET /api/stock-movements | historique filtrable | M A R | filtres | page | S19, S20 |
| POST /api/inventories | ouvre un inventaire (copie le stock théorique) | M A | storeId | inventaire | F10 |
| PATCH /api/inventories/:id/lines | saisit les quantités comptées | M A | [{partId, counted}] | lignes | S21 |
| POST /api/inventories/:id/validate | crée les mouvements d'ajustement des écarts ; transaction | M A | — | inventaire | F10 |
| GET/POST/PATCH /api/stores | magasins | A | site, code, name | magasin | S22 |

### Achats et contrats (F07)

| méthode chemin | fait | qui | entrée | sortie | parcours |
| --- | --- | --- | --- | --- | --- |
| GET /api/replenishment | articles sous le seuil + quantités proposées | M A R | site, store | propositions | S23 |
| POST /api/purchase-requests | crée une DA (depuis le réappro, un BT ou à la main) | M R A T | lignes, workOrderId? | DA | F07 |
| POST /api/purchase-requests/:id/approve · /reject | valide ou refuse | R A | comment | DA | S24 |
| POST /api/purchase-orders | crée une commande depuis des lignes de DA validées | M A | supplierId, lignes | commande | S24 |
| GET /api/purchase-orders/:id/pdf | bon de commande | M A R | — | PDF | S24 |
| POST /api/purchase-orders/:id/receipts | réception (partielle possible) : entrée en stock et coût moyen ; transaction | M A | lignes reçues, BL | réception | F07 |
| GET/POST/PATCH /api/suppliers | fournisseurs et sous-traitants | M A R | champs | fournisseur | S25 |
| GET/POST/PATCH /api/contracts | contrats liés aux équipements | R A | fournisseur, type, dates, équipements | contrat | S25 |

### Ressources, analyses, administration (F08, F11)

| méthode chemin | fait | qui | entrée | sortie | parcours |
| --- | --- | --- | --- | --- | --- |
| GET/POST/PATCH /api/technicians | intervenants, compétences, habilitations, absences | R A | champs | intervenant | S26 |
| GET /api/kpi | MTBF, MTTR, disponibilité, coûts, correctif / préventif, backlog, temps passé | R A T | site, période, équipement, famille | séries | S27 |
| GET /api/export/:list | export CSV ou Excel de toute liste filtrée | selon la liste | filtres, format | fichier | S27, listes |
| POST /api/attachments | envoi de fichier (miniature générée) | selon l'entité | entityType, entityId, fichier | pièce jointe | S04, S07, S11 |
| GET /api/attachments/:id · DELETE | télécharger ou supprimer | selon l'entité | — | fichier | — |
| GET /api/labels/pdf | étiquettes QR (équipements ou articles) | A R M | ids[] | PDF | S30 |
| GET/POST/PATCH /api/users | utilisateurs | A | login, nom, rôle, sites | utilisateur | F11, S28 |
| GET/POST/PATCH /api/roles | profils et matrice de droits | A | name, permissions | profil | S28 |
| GET/PUT /api/settings | SMTP, LDAP, logo, numérotation, champs obligatoires de clôture | A | clé, valeur | paramètres | S28 |
| GET/POST/PATCH /api/ref/:list | listes de référence (familles, compétences, types…) | A | — | — | S28 |
| GET /api/saved-filters · POST · DELETE | filtres enregistrés | connecté | screen, filters | filtre | listes |
| POST /api/admin/backup | sauvegarde immédiate | A | — | nom du fichier | S28 |

Environ **95 routes**, en comptant chaque méthode séparément.

**Webhooks entrants** : aucun. **Webhooks sortants** : aucun en v1. L'API REST
documentée (`could`) pourra plus tard servir un ERP ou Power BI, avec des jetons
d'API par utilisateur.

**Tâches planifiées** (worker ; chaque exécution est tracée dans `job_runs`) :

| tâche | fréquence | fait |
| --- | --- | --- |
| `preventive:generate` | toutes les 15 min | génère les BT des plans calendaires dont `next_due_at − lead_days ≤ maintenant`. Idempotent grâce à l'index unique, puis avance `next_due_at` si le recalcul se fait depuis la date prévue. |
| `preventive:meters` | à chaque relevé (dans la requête) + vérification horaire | plans compteur et mesure |
| `alerts:daily` | chaque jour à 6 h (heure du site) | BT en retard, stock sous le seuil, contrats et habilitations qui expirent dans 30 jours → widgets + e-mail si SMTP configuré |
| `sessions:purge` | chaque nuit | supprime les sessions expirées |
| `files:orphans` | chaque semaine | supprime les fichiers sans ligne `attachments` |
| `backup:nightly` | chaque nuit à 2 h | `pg_dump` + copie des fichiers, garde 30 jours, alerte si la sauvegarde échoue |

## Les points délicats

- **Fuseaux horaires et heure d'été** : tout est stocké en UTC. Le préventif calendaire calcule « +1 mois » dans le fuseau du site (`sites.timezone`), avec une bibliothèque de dates sûre (`date-fns-tz`). Sinon, un BT prévu à 8 h passe à 7 h ou 9 h au changement d'heure. Le « 31 + 1 mois » est ramené au dernier jour du mois suivant.
- **Recalcul du préventif** : avec `reschedule_from = 'completion'`, la prochaine échéance est calculée à la **clôture** du BT, dans la même transaction, et aucun nouveau BT n'est créé tant que le précédent est ouvert. C'est le défaut corrigé par rapport à l'original. Avec `'due_date'`, on avance d'une période depuis l'échéance prévue, et les retards ne décalent pas le cycle.
- **Idempotence** : le worker peut tourner deux fois (redémarrage, deux instances). Le verrou `pg_advisory_lock` et l'index unique (plan, échéance) empêchent les doublons. Côté interface, chaque formulaire d'envoi est désactivé pendant la requête, et `convert` refuse une DI déjà transformée.
- **Courses sur le stock** : deux techniciens qui sortent la dernière pièce en même temps. On verrouille la ligne avec `select … for update` sur `part_stock`, on vérifie, puis on écrit le mouvement et la quantité dans la même transaction. Le `check (quantity >= 0)` sert de dernier filet. Le coût moyen pondéré n'est recalculé que sur les entrées.
- **Modifications concurrentes d'un BT** : verrouillage optimiste. Le client renvoie `updated_at`, et le serveur répond 409 si la fiche a changé entre-temps, avec le message « rechargez la fiche ».
- **Numérotation** : les numéros DI-000001 et BT-000001 viennent de séquences, donc une transaction annulée laisse un trou. C'est acceptable en maintenance. Si une numérotation sans trou est exigée, on passera par une table compteur verrouillée.
- **Taille des fichiers** : 25 Mo au maximum. Les photos sont redimensionnées à 2 000 px et converties en JPEG/WebP à l'envoi, avec une miniature de 300 px. On contrôle le type réel du fichier, pas seulement son extension. Les fichiers sont servis par l'application après vérification des droits, jamais en accès direct.
- **Recherche** : `pg_trgm` suffit (codes et libellés). Pas de moteur de recherche à part.
- **Temps réel** : inutile en v1. Le tableau de bord se rafraîchit toutes les 60 s et le planning au retour sur la page.
- **Hors ligne** : hors périmètre. L'interface web responsive suppose le Wi-Fi de l'usine. À vérifier avec les zones blanches de vos ateliers.
- **E-mails** : ils partent du serveur SMTP de l'entreprise. Ils sont optionnels et ne bloquent jamais une action en cas d'échec : l'erreur est tracée.
- **Cloisonnement par site** : toutes les listes passent par une fonction `scopeToUserSites(query, user)`. Un test automatique vérifie que chaque route de liste l'utilise.
- **Sécurité en réseau local** : HTTPS par Caddy (certificat interne ou certificat de l'entreprise), cookies `Secure` + `SameSite=Lax`, protection CSRF sur les écritures, limitation des tentatives de connexion (5 échecs = 15 min de blocage), mots de passe en argon2id.
- **RGPD** : les données personnelles sont limitées aux noms, e-mails et temps de travail. La suppression d'un utilisateur le désactive et anonymise son nom. L'historique des BT est conservé, sinon les indicateurs n'ont plus de sens.
- **Mises à jour** : `docker compose pull && docker compose up -d`. Les migrations s'appliquent au démarrage, et une sauvegarde automatique est faite avant chaque migration.
- **Indicateurs** : le MTBF est le temps de fonctionnement divisé par le nombre de pannes (BT correctifs clôturés) ; le MTTR est la moyenne de `finished_at − started_at` ; la disponibilité vaut 1 − arrêt / période. Avec moins de 2 pannes, l'interface affiche « pas assez de données » au lieu d'un chiffre trompeur.

## Ordre de construction

### 1. Tranche verticale (prouve la stack, interface sommaire)

La boucle principale de bout en bout : se connecter, créer un équipement, signaler
une panne, la transformer en BT, le clôturer, voir l'historique.

- Écrans : S01, S02 (une simple liste), S03 (liste à plat), S04 (onglets Général et Historique), S07, S09, S10, S11 (description, temps, compte rendu, clôture)
- Tables : `sites`, `roles`, `users`, `user_sites`, `sessions`, `locations`, `equipment`, `technicians`, `work_requests`, `work_orders`, `work_order_labor`, `audit_log`
- Routes : auth, `/me`, equipment (CRUD, history), work-requests (create, list, convert, reject), work-orders (list, get, patch, status, close, labor)
- Infra : Docker Compose (app + db), migrations, compte admin créé au premier démarrage

### 2. Fonctions « must » (37), par domaine

1. **Patrimoine** : arbre S03, fiche S04 complète, S05, import Excel/CSV, pièces jointes, recherche S29.
2. **DI et BT** : portail demandeur S08, accepter, refuser et compléter, opérations, types, PDF du BT (S30), champs obligatoires de clôture et coûts.
3. **Préventif** : gammes S15, plans calendaires et compteurs S13 et S14, relevés S16, worker `preventive:generate`, recalcul depuis la clôture.
4. **Stock** : articles S18 et S19, magasins S22, mouvements S20, sortie sur BT, alertes de seuil.
5. **Planning** : S12 en lecture (grille par intervenant et par jour).
6. **Indicateurs et accueil** : S02 avec widgets, S27 (MTBF, MTTR, disponibilité), exports CSV/Excel.
7. **Administration et exploitation** : S28 (utilisateurs, profils, listes), interface responsive, sauvegarde et restauration, Caddy HTTPS.

### 3. Fonctions « should » (21), puis « could » (13)

- *Should* : restriction par site, arborescence fonctionnelle, traçabilité des déplacements, étiquettes QR, e-mails, diagnostic symptôme / cause / remède + S17, sous-traitance, glisser-déposer et charge du planning, préventif conditionnel, coût moyen pondéré, inventaire S21, nomenclature, réappro S23, achats S24, fournisseurs S25, compétences et habilitations S26, coûts par équipement, backlog, widgets personnalisables.
- *Could* : LDAP, amortissement, champs personnalisés, regroupement de DI, signature, contrôle des habilitations au planning, graphique des mesures, scan code-barres, contrats, budgets, multi-langues, journal consultable, API documentée.

### 4. Corrections issues de `/replica-entrepreneur`

Déjà intégrées d'après les avis lus pendant la recon : recalcul du préventif depuis
la clôture, indicateurs lisibles sans export, photos simples, stock aussi simple
que les interventions, portail demandeur sans limite d'utilisateurs. Les autres
viendront quand `/replica-entrepreneur` aura tourné.

## Étape suivante

`/replica-design` : couleurs, typographie, espacements et composants (avec leurs
états), écrits sous forme de jetons pour Tailwind, avec une identité propre à
Micromaint.
