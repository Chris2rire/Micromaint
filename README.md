# Micromaint

Logiciel de gestion de la maintenance (GMAO) installé sur un serveur de l'entreprise et utilisé depuis un navigateur.

> Projet en cours de construction. Le dossier `replica/` contient l'analyse fonctionnelle, l'architecture et le système de design.

## Installer sur le serveur (PIE-MAINT)

- **Windows, sans Docker (choix retenu pour PIE-MAINT)** : **[docs/INSTALLATION-WINDOWS.md](docs/INSTALLATION-WINDOWS.md)** — Node.js + PostgreSQL, scripts dans `windows/`.
- Linux ou Windows avec Docker : [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Démarrer en développement

Prérequis : Node.js 22 et PostgreSQL 16.

```bash
npm install
cp .env.example .env.local      # puis adapter DATABASE_URL
npm run db:migrate              # crée les tables
npm run db:seed                 # données de démonstration (mot de passe « micromaint » pour tous les comptes)
npm run dev                     # http://localhost:3000 — vitrine du design sur /design
```

Comptes de démonstration : `admin`, `cmartin` (responsable), `kbenali` et `jroux` (techniciens), `lfaure` (magasinier), `pdurand` (demandeur).

## Commandes utiles

| commande | rôle |
| --- | --- |
| `npm run tokens` | régénère `app/tokens.css` depuis `replica/design/tokens.json` |
| `npm run contrast` | vérifie les contrastes des couleurs (WCAG AA) |
| `npm run build` | compile l'application (mode autonome pour l'installation locale) |
| `npm run db:migrate` | applique les migrations de `db/migrations` |
| `npm run db:admin` | crée le premier administrateur si la base est vide |
| `npm run test:e2e` | test de bout en bout du parcours principal (Playwright) |

## Documents

- `replica/recon.md`, `replica/features.csv` : analyse fonctionnelle (écrans, parcours, fonctions)
- `replica/architecture.md`, `replica/schema.sql` : stack technique, base de données, API, ordre de construction
- `replica/design/` : jetons de design, spécifications des composants, rapport de contraste, aperçus
