# Carte de reconnaissance : DIMO Maint (GMAO) — version locale, interface web

Périmètre : le cœur de la GMAO (patrimoine/équipements, demandes d'intervention,
bons de travail, maintenance préventive, planning) et la gestion des pièces
détachées et du stock, avec des indicateurs de base. Les achats sont limités au
réapprovisionnement simple.
Pour : l'usage interne d'une entreprise. Le service maintenance est hébergé sur
un serveur local (réseau de l'entreprise) et utilisé depuis un navigateur. *(Hypothèse : à confirmer)*
Date : 2026-12-16
Méthode : sources publiques uniquement (pas de compte DIMO Maint utilisé). Clean-room :
on reproduit des fonctions et des parcours, jamais le code, les textes, les logos
ou les écrans de DIMO Maint.

> Remarque : aucune capture d'écran n'a été prise. Les écrans ci-dessous sont
> **déduits** des fonctions documentées. Ils ne viennent pas d'une observation
> directe. Le dossier `screens/` est vide. Si vous avez accès à une démo ou à un
> compte DIMO Maint (et que les conditions d'utilisation le permettent), ajoutez-y
> des captures pour affiner la carte.

## Sources

| # | source | URL | notes |
| --- | --- | --- | --- |
| 1 | Brochure DIMO Maint MX (cloud) | https://query.prod.cms.rt.microsoft.com/cms/api/am/binary/RW1iRz3 | liste de modules la plus complète : équipements, interventions, préventif, planning, stock, achats, accueil personnalisable |
| 2 | Brochure DIMO Maint OM (installée) | https://cdn-assets.inwink.com/68039bcb-1aaf-499b-9cd9-352f0414f3d1/105f92c3-7281-4059-8554-bf8a08e91233 | modèle le plus proche de la cible locale : client Windows + « OM DI Web » (formulaire de DI dans le navigateur), compétences/habilitations, MTBF/MTTR |
| 3 | Brochure OM (2ᵉ version) | https://cdn-assets.inwink.com/ae14eead-8338-4b6b-aede-35b09bddb5a9/5dc0425c-c986-4ab0-9526-f345743c29eb | extension « OM Com » : DI, demandes d'achat, compteurs et plannings pour un nombre illimité d'utilisateurs |
| 4 | Brochure DIMO Maint App | https://query.prod.cms.rt.microsoft.com/cms/api/am/binary/RW1iRz4 | parcours terrain : création de BT/DI, tournées de relevés, sorties de pièces, transformation DI → BT |
| 5 | Fiche App Store | https://apps.apple.com/fr/app/dimo-maint-app-mx/id1082711393 | fonctions mobiles, QR code, photos, dictée vocale |
| 6 | Brochure DIMO Maint FM | https://cdn-assets.inwink.com/2fc7d1cf-162b-408f-9389-6e679f494c16/5cab4ccf-99f0-4332-b2d5-0912adb79e44 | cycle d'exécution d'un BT : accepter, temps de trajet, temps d'intervention, pièces, signature |
| 7 | Avis Capterra (EN) | https://www.capterra.com/p/134729/DIMO-Maint/reviews/ | points forts et points faibles des utilisateurs |
| 8 | Avis Capterra p.2 | https://www.capterra.com/p/134729/DIMO-Maint/reviews/?page=2 | défaut du préventif : l'échéance n'est pas recalculée à partir de la date de clôture du BI |
| 9 | La Fabrique du Net | https://www.lafabriquedunet.fr/logiciel/dimomaint | positionnement, diagnostic IA, QR code, multisite |
| 10 | Infraspeak (comparatif) | https://infraspeak.com/en/compare/dimo-maint-review | gammes MX/OM/FM, prix, les modules achats/stock jugés moins intuitifs |
| 11 | SoftwareFinder (prix) | https://softwarefinder.com/cmms/dimo-maint | offres Express / Standard / Full |

## Boucle principale

Un problème est signalé sur un équipement (demande d'intervention). Le responsable
maintenance la valide et la transforme en bon de travail, puis la planifie. Le
technicien réalise l'intervention et saisit ses temps, ses pièces et son compte
rendu. Le BT est clôturé et alimente l'historique et les indicateurs de
l'équipement. Le préventif génère automatiquement des BT selon le calendrier,
les compteurs ou les mesures.

## Écrans

| ID | écran | route / accès | rôle | composants clés | états à prévoir |
| --- | --- | --- | --- | --- | --- |
| S01 | Connexion | `/login` | s'identifier (comptes locaux, annuaire LDAP/AD plus tard) | formulaire, message d'erreur | vide, erreur identifiants, compte désactivé |
| S02 | Accueil (tableau de bord) | `/` après connexion | vue personnelle : alertes, BT du jour, DI à valider, favoris, indicateurs, création rapide de DI | widgets déplaçables, cartes KPI, liste courte, bouton « Nouvelle DI » | vide (installation neuve), rempli, widget en erreur, mobile |
| S03 | Arborescence du patrimoine | menu Patrimoine | naviguer dans les sites, bâtiments, lignes et équipements, avec deux vues : géographique et fonctionnelle | arbre repliable, sélecteur de vue, recherche, fil d'Ariane | vide, rempli, résultat de recherche nul |
| S04 | Fiche équipement | clic dans S03 ou recherche | tout sur un équipement : onglets Général, Caractéristiques techniques, Compteurs et mesures, Historique, Préventif, Pièces associées, Documents, Calendrier, Amortissement | en-tête + onglets, tableaux, téléversement de pièces jointes, QR code | nouveau, rempli, sans historique, archivé, droits en lecture seule |
| S05 | Création / modification d'équipement | bouton « Nouveau » dans S03/S04 | saisir ou modifier un équipement, le déplacer dans l'arbre (déplacement tracé) | formulaire multi-sections, listes déroulantes, sélecteur de parent | vide, validation en erreur, enregistré |
| S06 | Liste des demandes d'intervention | menu Interventions > DI | trier les DI (nouvelles, en attente d'info, acceptées, refusées) | tableau filtrable, filtres enregistrés, badges de statut, actions groupées | vide, rempli, filtre sans résultat |
| S07 | Formulaire de DI simplifiée | bouton « Nouvelle DI » (S02, S04, S06) | signaler un besoin : équipement, symptôme, urgence, description, photo | formulaire court, sélecteur d'équipement (recherche ou QR), téléversement photo | vide, erreur, envoyée |
| S08 | Portail demandeur | `/demande` (accès limité, sans licence technicien) | pour les demandeurs occasionnels : créer une DI et suivre ses propres DI | formulaire S07, liste « Mes demandes » | vide, envoyée, suivi |
| S09 | Fiche DI (validation) | clic dans S06 | accepter, refuser, demander un complément ou transformer en BT | détail, historique des statuts, boutons d'action, commentaire | nouvelle, attente info, refusée, transformée (lien vers le BT) |
| S10 | Liste des bons de travail | menu Interventions > BT | suivre tous les BT : type (correctif, préventif, réglementaire), statut, priorité, intervenant, échéance | tableau, filtres, vue par statut (kanban possible), export | vide, rempli, en retard (alerte) |
| S11 | Fiche bon de travail | clic dans S10 / S09 | préparer, exécuter et clôturer : onglets Description, Opérations (gamme), Main-d'œuvre/temps, Pièces, Sous-traitance, Diagnostic (symptôme → cause → remède), Documents, Clôture | onglets, tableaux éditables, chronomètre ou saisie des temps, sélecteur d'article, signature | brouillon, planifié, en cours, en attente pièces, terminé, clôturé (lecture seule) |
| S12 | Planning | menu Planning | voir la charge et répartir les BT par intervenant et par jour, par glisser-déposer | calendrier jour/semaine/mois, lignes par intervenant, BT non planifiés en panneau latéral, barre de charge | vide, surcharge (rouge), conflit, absence |
| S13 | Liste des plans de préventif | menu Préventif | voir tous les plans, leurs prochaines échéances et ceux en retard | tableau, filtres par équipement/type | vide, rempli, échéance dépassée |
| S14 | Assistant de plan préventif | « Nouveau plan » dans S13 ou S04 | créer un plan en 5 étapes : 1 équipement(s), 2 déclenchement (calendrier / compteur / mesure conditionnelle), 3 périodicité et mode de recalcul, 4 gamme et durée, 5 ressources et pièces | assistant pas à pas, aperçu des prochaines échéances | brouillon, actif, suspendu |
| S15 | Gammes opératoires | menu Préventif > Gammes | modèles d'opérations réutilisables (étapes, durée, compétence, pièces, consignes de sécurité) | liste + fiche, lignes d'opération réordonnables | vide, rempli |
| S16 | Relevés de compteurs et mesures | menu Préventif > Relevés, ou S04 | saisir des relevés (tournée), voir l'historique et les seuils | tableau de saisie rapide, graphique de courbe, seuils | vide, valeur incohérente (inférieure au relevé précédent), seuil franchi |
| S17 | Arbre de défaillances | Paramétrage > Diagnostic | bibliothèque de symptômes, causes et remèdes par famille d'équipement | arbre éditable | vide, rempli |
| S18 | Liste des articles (pièces) | menu Stock > Articles | rechercher une pièce, voir le stock par magasin et les alertes de seuil | tableau, badges sous seuil / rupture, filtres | vide, rempli, rupture |
| S19 | Fiche article | clic dans S18 | référence, stock par magasin, emplacement, seuil mini, quantité de réappro, prix moyen, fournisseurs, équipements utilisateurs, historique des mouvements | onglets, tableaux | nouveau, rempli, article critique |
| S20 | Mouvement de stock | Stock > Mouvements, ou depuis S11 | entrée, sortie (sur BT ou libre), transfert entre magasins, retour | formulaire, scan code-barres/QR | vide, erreur (stock insuffisant), validé |
| S21 | Inventaire | Stock > Inventaire | compter le stock, voir les écarts et les valider | tableau de comptage, écarts colorés | en cours, validé |
| S22 | Magasins | Paramétrage > Magasins | gérer les magasins et les emplacements | liste + formulaire | vide, rempli |
| S23 | Réapprovisionnement | Stock > Réapprovisionnement | liste des articles sous le seuil et proposition de demande d'achat | tableau avec quantités proposées, bouton « Créer DA » | aucune proposition, propositions |
| S24 | Demandes d'achat / commandes / réceptions | menu Achats | suivre une DA jusqu'à la commande puis à la réception (qui crée l'entrée en stock) | liste + fiche, lignes, statut | brouillon, validée, commandée, partiellement reçue, reçue |
| S25 | Fournisseurs et contrats | menu Achats > Fournisseurs / Contrats | fournisseurs, sous-traitants, contrats de garantie, d'entretien et de sous-traitance liés aux équipements | liste + fiche, dates d'échéance | vide, contrat expirant (alerte) |
| S26 | Intervenants | menu Ressources | techniciens internes : compétences, habilitations (avec date d'expiration), coût horaire, calendrier d'absence | liste + fiche | vide, habilitation expirée (alerte) |
| S27 | Analyses et indicateurs | menu Analyses | MTBF, MTTR, disponibilité, taux de défaillance, coûts par équipement, répartition correctif/préventif, backlog, temps passé | graphiques, filtres par période/site/équipement, export CSV/Excel | pas assez de données, rempli |
| S28 | Paramétrage | menu Admin | utilisateurs, profils et droits, sites, familles d'équipements, types d'intervention, priorités, statuts, unités, champs personnalisés | listes de référence, matrice de droits | — |
| S29 | Recherche globale | barre en haut | trouver un équipement, un BT, une DI ou un article par code ou libellé | champ avec résultats groupés | aucun résultat |
| S30 | Impressions | depuis S04, S11, S19 | BT imprimable (PDF), étiquettes QR des équipements et des articles | aperçu PDF | — |

## Parcours

```
F01 Un demandeur signale une panne
    S08 (ou S07) -> confirmation -> S08 « Mes demandes » (suivi du statut)
    clics du parcours nominal : 4 (ouvrir, choisir l'équipement, décrire, envoyer)
    cas limites : équipement inconnu (choisir un emplacement à la place), photo trop lourde,
    doublon d'une DI déjà ouverte sur le même équipement

F02 Le responsable valide une DI et crée le BT
    S02 (widget « DI à valider ») -> S09 -> « Transformer en BT » -> S11 (pré-rempli) -> S12
    clics : 5
    cas limites : DI refusée (motif obligatoire), attente d'information, plusieurs DI regroupées dans un BT

F03 Le technicien réalise et clôture un BT
    S10 (« Mes BT ») -> S11 -> démarrer -> saisir temps + pièces (S20 intégré) + diagnostic + compte rendu -> terminer
    clics : environ 8
    cas limites : pièce en rupture (BT « en attente pièces »), BT réparti sur plusieurs jours,
    plusieurs intervenants, sous-traitant, clôture refusée si des champs obligatoires manquent

F04 Créer un plan préventif
    S04 ou S13 -> S14 (5 étapes) -> aperçu des échéances -> activer
    clics : environ 10
    cas limites : recalcul à partir de la date planifiée ou de la date de clôture réelle
    (défaut cité par les utilisateurs de DIMO Maint : à proposer en option),
    plan sur un groupe d'équipements, jours fériés

F05 Préventif déclenché par un compteur ou une mesure
    S16 (relevé) -> seuil atteint -> BT préventif créé automatiquement -> S10 / notification S02
    cas limites : relevé inférieur au précédent (compteur remis à zéro ?), valeur aberrante

F06 Sortir une pièce pour un BT
    S11 onglet Pièces -> choisir l'article et le magasin -> quantité -> validation (mouvement S20)
    cas limites : stock insuffisant, pièce non gérée en stock (achat direct), retour d'une pièce non utilisée

F07 Réapprovisionner
    S23 -> « Créer DA » -> S24 validation -> commande -> réception -> entrée en stock automatique
    cas limites : réception partielle, prix différent, fournisseur multiple

F08 Analyser un équipement
    S03 -> S04 onglet Historique -> S27 filtré sur l'équipement
    cas limites : équipement déplacé (garder l'historique), données insuffisantes pour MTBF

F09 Planifier la semaine
    S12 -> glisser des BT non planifiés vers un intervenant et un jour -> charge mise à jour
    cas limites : surcharge, intervenant absent, habilitation manquante pour l'opération

F10 Faire l'inventaire
    S21 -> saisir les quantités comptées -> valider les écarts -> mouvements d'ajustement

F11 Administrer
    S28 -> créer un utilisateur -> lui donner un profil (admin, responsable, technicien, magasinier, demandeur)
```

## Composants

| composant | variantes | états | utilisé sur |
| --- | --- | --- | --- |
| Bouton | principal, secondaire, discret, danger | normal, survol, focus, désactivé, chargement | tous |
| Champ de saisie | texte, nombre, date, date+heure, zone de texte | normal, focus, erreur, désactivé, lecture seule | formulaires |
| Liste déroulante / recherche | simple, multiple, avec recherche, liste de référence | vide, ouvert, sans résultat | formulaires |
| Sélecteur d'équipement | arbre + recherche + scan QR | vide, sélectionné | S05, S07, S11, S14, S16 |
| Arbre | patrimoine, défaillances | replié, déplié, sélectionné, glisser | S03, S17 |
| Tableau de données | simple, éditable, avec actions groupées | vide, chargement, rempli, tri, filtre, pagination | toutes les listes |
| Barre de filtres | rapide, avancée, filtres enregistrés | — | listes |
| Badge de statut | DI, BT, stock, plan préventif, priorité | couleurs par statut | listes, fiches |
| Onglets | horizontal | actif, désactivé, compteur | S04, S11, S19 |
| Fenêtre modale | confirmation, formulaire | ouverte, envoi en cours | actions |
| Notification (toast) | succès, erreur, info | — | tous |
| Widget de tableau de bord | KPI, liste, mini-planning, alerte | chargement, vide, erreur | S02 |
| Calendrier / planning | jour, semaine, mois, par ressource | glisser, surcharge, conflit | S12, S04 |
| Assistant pas à pas | 5 étapes | étape active, terminée, en erreur | S14 |
| Graphique | courbe, barres, camembert | pas de données | S16, S27 |
| Téléversement de fichier | photo, document | glisser, en cours, erreur | S04, S07, S11 |
| Fil d'Ariane / navigation latérale | — | — | tous |
| Historique / journal | chronologie | — | S04, S09, S11 |

## Modèle de données déduit

```
Site            id, code, nom, adresse
                preuve : multisite (sources 1, 9) ; confiance : haute

Emplacement     id, site_id, parent_id, code, nom, type (bâtiment|zone|ligne)
                preuve : arborescence géographique (sources 1, 2) ; confiance : haute

Equipement      id, code, nom, famille_id, emplacement_id, parent_id (fonctionnel), fabricant,
                modele, num_serie, date_mise_service, criticite, statut (actif|arrêté|réformé),
                valeur_achat, duree_amortissement, qr_code, champs_perso (json)
                preuve : fiche équipement, multi-arborescence, amortissement, QR (sources 1, 2, 5) ; confiance : haute

MouvementEquipement  id, equipement_id, ancien_emplacement, nouvel_emplacement, date, user_id
                preuve : « traçabilité des changements, des déplacements » (source 1) ; confiance : haute

Famille         id, nom, parent_id   (sert aussi pour l'arbre de défaillances) ; confiance : moyenne

Compteur        id, equipement_id, nom, unite, type (compteur|mesure), seuil_min, seuil_max
Releve          id, compteur_id, valeur, date, user_id
                preuve : préventif compteur/conditionnel, tournées de relevés (sources 1, 4) ; confiance : haute

DemandeIntervention  id, numero, equipement_id?, emplacement_id?, demandeur_id, symptome_id?,
                description, urgence, statut (nouvelle|attente_info|acceptée|refusée|transformée),
                motif, bt_id?, photos, created_at
                preuve : sources 1, 2, 4 ; confiance : haute (les statuts sont une supposition)

BonTravail      id, numero, type (correctif|préventif|réglementaire|amélioration), equipement_id,
                di_id?, plan_preventif_id?, priorite, statut (brouillon|planifié|en_cours|
                attente_pieces|terminé|clôturé), date_prevue, duree_prevue, date_debut, date_fin,
                compte_rendu, cause_id, remede_id, arret_production (minutes), cout_total
                preuve : sources 1, 2, 6 ; confiance : haute (les statuts sont une supposition)

BTOperation     id, bt_id, ordre, libelle, duree, fait (bool)            confiance : moyenne
BTTemps         id, bt_id, intervenant_id, debut, fin, duree, type (trajet|travail)
                preuve : source 6 ; confiance : haute
BTPiece         id, bt_id, article_id, magasin_id, quantite, prix_unitaire   ; confiance : haute
BTSousTraitance id, bt_id, fournisseur_id, montant, description           ; confiance : moyenne

Gamme           id, nom, famille_id?, description
GammeOperation  id, gamme_id, ordre, libelle, duree, competence_id?, consignes
                preuve : « gammes opératoires de maintenance » (sources 1, 2) ; confiance : haute

PlanPreventif   id, nom, equipement_id, gamme_id, declenchement (calendrier|compteur|mesure),
                periodicite_valeur, periodicite_unite, compteur_id?, seuil, recalcul
                (date_prevue|date_cloture), prochaine_echeance, actif, intervenant_id?
                preuve : sources 1, 2, 8 ; confiance : haute (le champ recalcul est un ajout)

Symptome / Cause / Remede  id, famille_id, libelle, parent (arbre)
                preuve : « arbre des défaillances (symptômes, diagnostics, remèdes) » (source 2) ; confiance : haute

Intervenant     id, user_id?, nom, cout_horaire, equipe, actif
Competence      id, nom ;  IntervenantCompetence (intervenant_id, competence_id, niveau)
Habilitation    id, intervenant_id, type, date_obtention, date_expiration
                preuve : source 2 ; confiance : haute

Article         id, reference, designation, unite, prix_moyen (CMUP), critique, gere_en_stock
Magasin         id, site_id, nom ;  Emplacement de stockage (texte)
StockArticle    article_id, magasin_id, quantite, emplacement, seuil_mini, qte_reappro
MouvementStock  id, article_id, magasin_id, type (entrée|sortie|transfert|ajustement|retour),
                quantite, prix_unitaire, bt_id?, reception_id?, date, user_id
                preuve : multi-magasins, mouvements, affectation d'une pièce sur un bon (source 1) ; confiance : haute
ArticleEquipement  article_id, equipement_id   (nomenclature / pièces associées) ; confiance : moyenne

Fournisseur     id, nom, contact, type (fournisseur|sous-traitant)
ArticleFournisseur  article_id, fournisseur_id, ref_fournisseur, prix, delai
DemandeAchat    id, statut, demandeur_id, lignes (article_id, quantite)
Commande        id, fournisseur_id, statut, lignes ; Reception (commande_id, lignes, date)
                preuve : « DA, commande, réception » (source 1) ; confiance : haute

Contrat         id, fournisseur_id, type (garantie|entretien|sous-traitance), debut, fin,
                montant ; ContratEquipement (contrat_id, equipement_id)
                preuve : sources 1, 2 ; confiance : haute

Document        id, entite, entite_id, nom, fichier, type      confiance : haute
Utilisateur     id, login, nom, email, mot_de_passe_hash, profil_id, sites autorisés
Profil          id, nom, droits (json : module × lire/créer/modifier/supprimer)
                preuve : profils superviseurs, utilisateurs, demandeurs, invités (source 1) ; confiance : haute
Journal         id, entite, entite_id, action, avant, apres, user_id, date   (supposition)
```

Relations : Site 1-n Emplacement 1-n Equipement ; Equipement 1-n Compteur 1-n Releve ;
Equipement 1-n DemandeIntervention ; DemandeIntervention n-1 BonTravail ; Equipement 1-n BonTravail ;
PlanPreventif n-1 Equipement, n-1 Gamme, 1-n BonTravail ; BonTravail 1-n BTTemps, BTPiece, BTOperation ;
Article n-n Magasin (StockArticle) ; MouvementStock n-1 Article, n-1 BonTravail ;
Intervenant n-n Competence ; Contrat n-n Equipement.

## Matrice de fonctions

Voir `features.csv`. Must : 37, should : 21, could : 13, skip : 7 (78 lignes).

## Hors périmètre (impossible ou à ne pas reproduire)

- La marque DIMO Maint, son logo, ses textes, ses écrans et ses icônes : il faudra un nom et une identité propres (`/replica-brand`).
- Les intégrations propriétaires (ERP, GPAO, MES, supervision GTB/GTC) : elles dépendent de vos propres systèmes, pas de DIMO. Elles pourront être ajoutées plus tard avec une API ou des imports.
- L'hébergement SaaS, la certification ISO 27001 et le support DIMO : ce sont des services, pas des fonctions.
- L'application mobile native avec mode hors ligne : remplacée en v1 par une interface web responsive, utilisable sur tablette via le réseau local.
- Le diagnostic par IA et le compte rendu vocal : possibles plus tard, avec un modèle local ou une API externe, mais pas dans la v1.
- Le module FM (multi-clients, devis, factures, SLA) : c'est un autre produit.

## Points d'amélioration relevés dans les avis (à intégrer dès la v1)

- Recalcul de l'échéance préventive à partir de la date de clôture réelle (en option par plan).
- Indicateurs lisibles directement dans l'application, sans passer par un export (export CSV quand même).
- Gestion simple des photos : glisser-déposer, miniatures, compression automatique.
- Un module stock et achats aussi simple à utiliser que les interventions.
- Pas de restriction par licence : tous les utilisateurs du réseau ont accès au portail demandeur.

## Taille

Écrans : 30. Parcours : 11. Entités : environ 35.
Parties difficiles :
1. Le moteur de préventif (calendrier, compteur, mesure, recalcul, génération automatique sans doublon).
2. Le planning en glisser-déposer avec calcul de charge et contrôle des habilitations.
3. La cohérence du stock (mouvements, coût moyen pondéré, réservations, inventaire), plus les droits par profil et par site.

Taille : **M à L**. Comptez quelques semaines pour un MVP utilisable (S01–S11, S13–S14, S16, S18–S20, S28) et environ un trimestre pour tout le périmètre ci-dessus.

Étape suivante : `/replica-architect` (stack locale, schéma SQL, API et ordre de construction).
