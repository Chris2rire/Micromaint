# Micromaint

Logiciel de gestion de la maintenance (GMAO) installé sur un serveur de l'entreprise et utilisé depuis un navigateur.

> Projet en cours de construction. Le dossier `replica/` contient l'analyse fonctionnelle, l'architecture et le système de design.

## Démarrer en développement

Prérequis : Node.js 22.

```bash
npm install
npm run dev          # http://localhost:3000 — vitrine du design sur /design
```

## Commandes utiles

| commande | rôle |
| --- | --- |
| `npm run tokens` | régénère `app/tokens.css` depuis `replica/design/tokens.json` |
| `npm run contrast` | vérifie les contrastes des couleurs (WCAG AA) |
| `npm run build` | compile l'application (mode autonome pour l'installation locale) |

## Documents

- `replica/recon.md`, `replica/features.csv` : analyse fonctionnelle (écrans, parcours, fonctions)
- `replica/architecture.md`, `replica/schema.sql` : stack technique, base de données, API, ordre de construction
- `replica/design/` : jetons de design, spécifications des composants, rapport de contraste, aperçus
