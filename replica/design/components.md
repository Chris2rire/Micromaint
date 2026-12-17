# Composants de Micromaint

Ce fichier décrit le système de design de Micromaint : rôles, échelles et
comportements. Il ne reprend ni la marque, ni les écrans, ni les icônes, ni les
textes de DIMO Maint. Aucune capture de l'original n'a été mesurée (voir
`recon.md`). Les composants viennent de la liste de la recon et des conventions
habituelles d'une GMAO : tableaux denses, statuts colorés, fiches à onglets.

- **Jetons** : `tokens.json` → `app/tokens.css` (variables CSS) → `@theme` Tailwind dans `app/globals.css`. Les composants utilisent `bg-surface`, `text-muted`, `border-input`… et jamais de couleur en dur.
- **Icônes** : [Lucide](https://lucide.dev) (licence ISC), en 16 px dans le texte et 20 px dans la navigation, avec un trait de 1,75.
- **Police** : Inter (licence OFL), auto-hébergée avec `next/font` : aucun appel à Internet. Chiffres tabulaires dans les tableaux.
- **Base accessible** : primitives Radix (Dialog, Tabs, Select, Dropdown, Tooltip, Toast, Checkbox), stylées dans `components/ui/`.
- **Langue** : tous les libellés sont écrits pour Micromaint, en français.
- **Vitrine** : la page `/design` montre chaque composant dans tous ses états. C'est la vérification du système avant de construire les écrans.

Conventions communes à tous les composants :
- **Focus** : anneau de 2 px `focus-ring` décalé de 2 px (`outline-offset`), visible seulement au clavier (`:focus-visible`).
- **Désactivé** : `opacity .5`, `cursor-not-allowed`, plus aucune interaction. On ne compte jamais sur la seule couleur.
- **Tactile** : sous `lg` (1024 px), toute cible fait au moins 44 px de haut.
- **Mouvement** : `motion.base` (180 ms), et aucune animation si `prefers-reduced-motion`.

---

## Actions

```
Button
  variantes  primary (accent), secondary (bordure), ghost (sans fond), danger, link
  tailles    sm 32 px, md 36 px (par défaut), lg 44 px (tablette, actions principales)
  états      default, hover (accent-hover), active (translateY 1px), focus-visible, disabled,
             loading (spinner à gauche, libellé conservé, aria-busy, clic bloqué)
  jetons     radius md, texte base/600, padding x 12 (sm 10, lg 16), gap icône 8
  a11y       vrai <button type="button|submit">. Bouton icône seule : aria-label obligatoire + Tooltip
  utilisé    partout ; primary = une seule action principale par écran (Enregistrer, Clôturer le BT)

IconButton
  variantes  ghost, secondary ; tailles 32 / 36 / 44 (carré)
  a11y       aria-label obligatoire, Tooltip au survol et au focus
  utilisé    barres d'outils des tableaux, en-têtes de fiche, arbre

ButtonGroup / SplitButton
  usage      « Transformer en BT » + menu (rattacher à un BT existant), « Exporter » + format
  a11y       le menu est un DropdownMenu Radix (flèches, Échap, retour du focus)
  utilisé    S09, S10, S18
```

## Saisie

```
Field (enveloppe)
  contient   Label (base/500), contrôle, aide (sm, text-muted), erreur (sm, danger, icône alerte)
  états      default, required (astérisque + « obligatoire » pour les lecteurs d'écran), error, disabled, read-only
  a11y       <label for>, aria-describedby → aide + erreur, aria-invalid si erreur
  règle      erreur affichée à la sortie du champ ou à l'envoi, jamais pendant la frappe

Input
  types      text, number (chiffres tabulaires, alignés à droite dans les tableaux), date, datetime-local, search, password
  tailles    md 36 px (bureau), lg 44 px + texte 16 px (tablette, portail demandeur)
  états      default (border-input), hover (border-strong → text-muted), focus (anneau accent),
             error (bordure danger + message), disabled (surface-sunken), read-only (sans bordure, fond surface)
  options    préfixe et suffixe (icône, unité « h », « € »), bouton effacer sur search
  utilisé    tous les formulaires

Textarea
  hauteur    3 lignes au minimum, s'agrandit automatiquement jusqu'à 12 lignes, compteur facultatif
  utilisé    description de DI, compte rendu de BT, consignes

Select
  base       Radix Select pour les listes courtes (< 15 options) ; Combobox au-delà
  états      fermé, ouvert, option survolée, option sélectionnée (coche), vide (« Aucune option »), disabled
  a11y       flèches, saisie pour aller à une option, Échap ferme, retour du focus

Combobox (recherche)
  usage      listes de référence longues : intervenant, fournisseur, article, famille
  états      vide, saisie en cours (chargement), résultats, aucun résultat (« Aucun résultat pour “…” » + action
             « Créer » si autorisé), multiple (puces supprimables)
  a11y       role=combobox, aria-expanded, aria-activedescendant

EquipmentPicker
  usage      choisir un équipement : recherche (code ou nom), parcours de l'arbre, scan QR (caméra sur tablette)
  rendu      champ qui ouvre un panneau : onglets « Rechercher » / « Parcourir » / « Scanner »
  états      vide, sélectionné (code mono + nom + chemin en text-muted), équipement arrêté (badge), aucun résultat,
             caméra refusée (message + repli sur la saisie)
  utilisé    S05, S07, S08, S11, S14, S16, S20

Checkbox / Switch / RadioGroup
  tailles    16 px de case dans une zone cliquable de 44 px sur tablette
  états      non coché, coché, indéterminé (checkbox de tableau), disabled, focus
  utilisé    sélection multiple dans les tableaux, opérations de BT (S11), paramètres

DateRangePicker
  usage      filtres de période (S27), planning ; préréglages : 7 j, 30 j, 12 mois, cette année
  a11y       saisie clavier possible, calendrier en complément

FileUpload
  variantes  zone de dépôt (S04, S11) ; bouton « Ajouter une photo » qui ouvre la caméra sur tablette (S07, S08)
  états      vide, survol de dépôt (bordure accent en pointillés), envoi (barre de progression par fichier),
             terminé (miniature + nom + taille + supprimer), erreur (type refusé, > 25 Mo : message par fichier)
  règle      images compressées côté serveur ; aperçu en grand dans une modale
```

## Affichage des données

```
DataTable
  base       TanStack Table, pagination, tri et filtres côté serveur
  densité    normale 40 px par ligne, compacte 32 px (préférence utilisateur), cartes sous lg
  colonnes   texte à gauche, nombres et montants à droite (tabular-nums), codes en mono, statut en Badge
  états      chargement (5 lignes Skeleton), vide (EmptyState), filtres sans résultat (EmptyState
             + « Effacer les filtres »), erreur (Alert + Réessayer), ligne survolée (surface),
             ligne sélectionnée (accent-soft), ligne en retard (liseré gauche 3 px danger)
  outils     barre de filtres, recherche, sélecteur de colonnes, export, actions groupées
             (bandeau « 3 sélectionnés » au-dessus du tableau)
  a11y       vrai <table>, en-tête triable = <button> avec aria-sort, case « tout sélectionner » indéterminée
  utilisé    S06, S10, S13, S18, S20, S21, S23, S24, S25, S26

FilterBar
  contient   recherche, filtres rapides (puces : « Mes BT », « En retard », « Urgents »), filtres avancés
             (tiroir), filtres enregistrés (menu)
  états      aucun filtre, filtres actifs (compteur + « Effacer »)

Badge / StatusBadge
  rendu      fond <rôle>-soft, texte <rôle>, radius pill, xs/500, hauteur 22 px, point de 6 px facultatif
  statuts    voir tokens.json → status (BT, DI, priorité, stock, plan préventif)
  a11y       le texte du libellé suffit sans la couleur (« En attente pièces », pas seulement orange)

PriorityIndicator
  rendu      P1 Urgent (danger, icône), P2 Haute (warning), P3 Normale (neutral), P4 Basse (neutral, text-muted)

Tree
  usage      arborescence géographique et fonctionnelle (S03), arbre de défaillances (S17)
  états      replié, déplié, sélectionné (accent-soft + texte accent), survol, chargement d'un nœud,
             recherche (correspondances surlignées et branches ouvertes), vide, glisser (S17)
  a11y       role=tree / treeitem, flèches haut et bas, droite pour déplier, gauche pour replier, Entrée pour ouvrir
  rendu      indentation de 16 px par niveau, icône selon le type (site, bâtiment, zone, ligne, équipement)

Tabs
  rendu      soulignement de 2 px accent sous l'onglet actif, compteur facultatif (« Pièces 3 »)
  états      actif, survol, disabled, débordement (défilement horizontal + flèches)
  a11y       Radix Tabs (role=tablist, flèches, Début et Fin)
  règle      l'onglet actif est dans l'URL (?tab=historique)
  utilisé    S04, S11, S19

DetailHeader (en-tête de fiche)
  contient   fil d'Ariane, code (mono) + titre, StatusBadge, méta (site, emplacement, dates), actions à droite
  états      normal, lecture seule (BT clôturé : bandeau d'info + actions masquées), archivé
  utilisé    S04, S09, S11, S19

DescriptionList
  rendu      libellé (sm, text-muted) au-dessus de la valeur, grille de 2 à 4 colonnes ; « — » si vide
  utilisé    onglets Général des fiches

Timeline (historique)
  rendu      ligne verticale, une pastille colorée par type d'événement, date relative + absolue en info-bulle
  états      vide (« Aucun événement pour l'instant »), chargement, « Voir plus »
  utilisé    S04, S09, S11

KpiCard
  contient   libellé, valeur (kpi 32 px, tabular-nums), unité, variation (flèche + %, en couleur ET en texte),
             période, mini-courbe facultative
  états      chargement, pas assez de données (« — » + explication), erreur
  utilisé    S02, S27

Chart
  base       Recharts ; palette tirée des rôles (accent, info, success, warning, danger, neutral)
  règles     axes en text-muted, grille border, info-bulle = Popover, légende cliquable ;
             seuils en pointillés danger (S16) ; résumé des données en tableau pour les lecteurs d'écran
  états      chargement, pas de données, erreur

Meter (jauge de stock / de charge)
  rendu      barre de 6 px : success < 80 %, warning 80–100 %, danger > 100 % (charge du planning) ;
             pour le stock : rapport quantité / seuil
  a11y       role=meter avec aria-valuenow / min / max et texte visible

Skeleton
  rendu      surface-sunken, animation de pulsation (désactivée si mouvement réduit)
```

## Retours et superpositions

```
Alert (bandeau dans la page)
  variantes  info, success, warning, danger ; icône + titre + texte + action facultative + fermer facultatif
  a11y       role=alert pour danger, role=status sinon
  utilisé    BT clôturé en lecture seule, stock insuffisant, erreurs de chargement

Toast
  base       Radix Toast, en bas à droite (en haut sur mobile), 5 s, pause au survol, pile de 3 au maximum
  variantes  success, error (reste affiché jusqu'à fermeture), info ; action facultative (« Annuler », « Voir le BT »)
  a11y       région aria-live polite (assertive pour error)

Dialog (modale)
  tailles    sm 400, md 560, lg 720 px
  contient   titre, description, contenu, pied avec Annuler (secondary) + action (primary ou danger)
  états      ouverte, envoi en cours (action en loading, fermeture bloquée), erreur dans la modale
  a11y       Radix Dialog : piège du focus, Échap, retour du focus, aria-labelledby
  usage      refuser une DI (motif obligatoire), confirmer une suppression, sortie de pièce rapide

ConfirmDialog
  règle      action destructrice = bouton danger nommé (« Supprimer l'équipement »), jamais « OK »

Drawer (tiroir latéral)
  largeur    480 px (plein écran sous md)
  usage      filtres avancés, création rapide, aperçu d'un BT depuis le planning
  a11y       comme Dialog

DropdownMenu
  usage      actions de ligne (⋯), menu utilisateur, export
  états      élément survolé, désactivé (avec raison en info-bulle), danger (texte danger), séparateurs

Tooltip
  règle      jamais d'information indispensable seulement dans une info-bulle ; délai 400 ms ; aussi au focus clavier

EmptyState
  contient   icône Lucide 32 px (text-muted), titre, phrase d'explication, action principale
  variantes  première utilisation (« Ajoutez votre premier équipement » + Importer / Créer),
             aucun résultat de filtre (« Effacer les filtres »), pas de droits (« Demandez l'accès à un administrateur »)
```

## Navigation et mise en page

```
AppShell
  contient   Sidebar + Header + zone de contenu (max 1440 px, marges 24 px, 16 px sous md)
  sous lg    la barre latérale devient un tiroir ouvert par un bouton menu dans le Header

Sidebar
  largeur    240 px, réduite à 64 px (icônes + info-bulles), choix mémorisé
  rendu      fond sidebar-bg, entrées 40 px (44 sous lg), icône 20 + libellé, groupe titré
             (Patrimoine, Interventions, Préventif, Stock, Achats, Analyses, Administration)
  états      survol (sidebar-hover), actif (sidebar-active + barre de 3 px warning-strong à gauche),
             compteur (DI à valider), entrée masquée si pas de droit
  a11y       <nav aria-label="Navigation principale">, aria-current="page"

Header
  hauteur    56 px
  contient   recherche globale (Ctrl+K), bouton « Nouvelle DI », sélecteur de site, notifications, menu utilisateur

Breadcrumb
  rendu      sm, text-muted, séparateur chevron, dernier élément en text sans lien ; tronqué au milieu si long
  a11y       <nav aria-label="Fil d'Ariane">, aria-current

CommandPalette (recherche globale, S29)
  base       Dialog + Combobox, Ctrl+K ou « / »
  résultats  groupés : Équipements, BT, DI, Articles ; code mono + libellé + statut
  états      vide (recherches récentes), chargement, aucun résultat

PageHeader
  contient   titre (xl), description facultative, actions à droite ; passe sur deux lignes sous md

Card / Panel
  rendu      bg, bordure border, radius lg, shadow card ; en-tête avec titre lg + actions

Stepper (assistant)
  usage      plan préventif en 5 étapes (S14)
  rendu      étapes numérotées : à venir (neutral), active (accent), terminée (success + coche), en erreur (danger)
  règle      Suivant valide l'étape ; Précédent garde la saisie ; récapitulatif avant d'activer
  a11y       <ol>, aria-current="step"

DashboardWidget
  base       Card avec poignée de déplacement (dnd-kit), menu (retirer, actualiser)
  états      chargement, vide, erreur, mode édition (bordure pointillée)
  utilisé    S02
```

## Composants propres à la GMAO

```
PlanningGrid
  rendu      lignes = intervenants (avec Meter de charge), colonnes = jours ; colonne « À planifier » à gauche ;
             blocs de BT colorés par type (préventif info, correctif accent, réglementaire warning), hauteur ∝ durée
  états      glisser (fantôme + case cible surlignée), surcharge (cellule danger-soft + icône),
             absence (hachures surface-sunken + « Absent »), habilitation manquante (avertissement à la dépose),
             conflit (deux personnes ont modifié en même temps : toast + rechargement)
  a11y       alternative clavier : sur un BT, Entrée ouvre « Affecter à… » (intervenant + date) ; liste équivalente
  utilisé    S12

WorkOrderCard
  contient   numéro, titre, équipement, priorité, statut, échéance, intervenant (avatar à initiales)
  utilisé    planning, vue cartes du tableau sous lg, widgets d'accueil

LaborTimer (chronomètre)
  rendu      grand bouton Démarrer / Arrêter (lg 44 px), durée en cours (mono, tabular-nums), type Travail / Trajet
  états      arrêté, en cours (point vert pulsé + durée), autre BT en cours (« Vous avez un chronomètre ouvert
             sur BT-000123 » + lien)
  utilisé    S11

PartLineEditor
  usage      sortie de pièces sur un BT : article (Combobox), magasin, quantité, stock disponible affiché
  états      stock suffisant, insuffisant (erreur + « Créer une demande d'achat »), pièce non stockée (achat direct)
  utilisé    S11, S20

MeterReadingRow
  usage      saisie rapide d'une tournée : un équipement et un compteur par ligne, dernière valeur et date, champ nouvelle valeur
  états      valeur inférieure (avertissement + case « Remise à zéro »), seuil franchi (badge danger), enregistré (coche)
  utilisé    S16

QrLabel (impression)
  rendu      PDF : QR, code (mono, gras), nom, site ; formats A4 planche 3×8 et étiquette 50×25 mm
  utilisé    S30
```

## Ce qui reste à faire par `/replica-brand`

- remplacer la valeur provisoire d'`accent` (et `accent-hover`, `accent-soft`, `focus-ring`) par la couleur de Micromaint, puis relancer `contrast.py` ;
- créer un logo original et une icône d'application ;
- éventuellement changer la police (une autre police libre : IBM Plex Sans, Manrope…).

---

## Construit dans le code (vitrine `/design`)

| fichier | composants |
| --- | --- |
| `components/ui/button.tsx` | Button (5 variantes, 3 tailles, loading, disabled), IconButton |
| `components/ui/field.tsx` | Field (libellé, aide, erreur, obligatoire), Input (préfixe, suffixe, effacer, nombre, lecture seule), Textarea |
| `components/ui/select.tsx` | Select (Radix) |
| `components/ui/checkbox.tsx` | Checkbox (coché, indéterminé, désactivé) |
| `components/ui/badge.tsx` | Badge, StatusBadge (BT, DI, stock, plan), PriorityIndicator |
| `components/ui/overlays.tsx` | Dialog (avec blocage pendant l'envoi), Menu, Tooltip, Tabs |
| `components/ui/toast.tsx` | ToastProvider + useToast |
| `components/ui/display.tsx` | Alert, Card, KpiCard, Skeleton, EmptyState, Meter, Breadcrumb, PageHeader, DescriptionList |
| `components/ui/data.tsx` | DataTable (tri, sélection, chargement, vide, retard), Tree (clavier), Stepper |
| `components/ui/gmao.tsx` | WorkOrderCard, LaborTimer, FileUpload |
| `components/app-shell.tsx` | AppShell : Sidebar (réductible, tiroir sous 1024 px), Header |

Restent à construire avec les écrans (`/replica-build`), car ils dépendent des
données : Combobox et EquipmentPicker, DateRangePicker, FilterBar complète,
CommandPalette, Drawer, Timeline, Chart, PlanningGrid, PartLineEditor,
MeterReadingRow, DashboardWidget, QrLabel, et la vue en cartes du DataTable
sous 1024 px.

Vérifications faites :
- `npm run build` sans erreur de type ni de lint ;
- page `/design` capturée en 1440 px et en 820 px (tablette), sans erreur dans la console : `apercu-desktop.jpg`, `apercu-tablette.jpg` ;
- `contrast-report.txt` : 34 paires, 0 échec AA.
