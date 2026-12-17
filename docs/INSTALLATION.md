# Installer Micromaint sur le serveur PIE-MAINT

Micromaint tourne entièrement sur le serveur PIE-MAINT. Les utilisateurs l'ouvrent dans leur navigateur à l'adresse **https://pie-maint**, depuis un PC ou une tablette du réseau de l'entreprise. Rien n'est envoyé sur Internet.

## 1. Ce qu'il faut sur PIE-MAINT

| | minimum | recommandé |
| --- | --- | --- |
| processeur | 2 cœurs | 4 cœurs |
| mémoire | 4 Go | 8 Go |
| disque | 50 Go | 100 Go (photos) |
| système | Linux 64 bits (Ubuntu Server 22.04 ou plus récent), ou Windows Server 2019+ / Windows 10-11 Pro | |
| logiciel | **Docker** avec Docker Compose | |

- **Sous Linux** : installer Docker Engine (`https://docs.docker.com/engine/install/`).
- **Sous Windows** : installer Docker Desktop (avec WSL 2). Le régler pour qu'il démarre avec Windows.

Le serveur doit pouvoir télécharger les images Docker **lors de l'installation et des mises à jour** (accès à Internet ou à un miroir interne). Ensuite, Micromaint fonctionne sans Internet.

## 2. Récupérer Micromaint

```bash
git clone https://github.com/Chris2rire/Micromaint.git
cd Micromaint
```

Sans Git, vous pouvez aussi télécharger l'archive ZIP depuis GitHub (bouton « Code » → « Download ZIP ») et la décompresser.

## 3. Régler les paramètres

```bash
cp docker/.env.example docker/.env
```

Ouvrez `docker/.env` et remplissez :

- `SERVER_NAME=pie-maint` : le nom du serveur sur le réseau ;
- `POSTGRES_PASSWORD` : un mot de passe long et aléatoire. **Ne le changez plus ensuite.**
- `ADMIN_PASSWORD` : le mot de passe du premier compte `admin` ;
- `BACKUP_DIR` : le dossier des sauvegardes, idéalement **sur une autre machine** (NAS, partage réseau).

## 4. Démarrer

```bash
docker compose -f docker/compose.yml --env-file docker/.env up -d --build
```

La première fois, comptez quelques minutes. Pour suivre le démarrage :

```bash
docker compose -f docker/compose.yml logs -f app
```

La ligne « Compte administrateur créé : admin » apparaît au tout premier démarrage.

## 5. Première connexion

1. Sur un poste du réseau, ouvrez **https://pie-maint**.
2. Connectez-vous avec `admin` et le mot de passe choisi à l'étape 3.
3. Dans **Paramétrage** :
   - **Sites et emplacements** : renommez le site principal, puis créez vos bâtiments, ateliers et lignes ;
   - **Familles** : créez vos familles d'équipements (Pompes, Convoyeurs…) ;
   - **Utilisateurs** : créez les comptes. Cochez « intervient sur les équipements » pour les techniciens et indiquez leur coût horaire.
4. Dans **Équipements**, créez vos équipements.

### Alerte « connexion non sécurisée »

Caddy crée son propre certificat HTTPS. Les navigateurs l'affichent comme « non reconnu » tant que son certificat racine n'est pas installé sur les postes. Trois solutions :

- **Recommandé** : installer le certificat racine de Caddy sur les postes. Le service informatique peut le déployer par stratégie de groupe. Pour récupérer le fichier :
  `docker compose -f docker/compose.yml cp caddy:/data/caddy/pki/authorities/local/root.crt ./micromaint-racine.crt`
- Utiliser le certificat de l'entreprise : voir les commentaires dans `docker/Caddyfile`.
- Accepter l'alerte une fois par poste (dépannage seulement).

### Le nom « pie-maint » ne répond pas

Le poste doit pouvoir trouver PIE-MAINT par son nom. C'est généralement déjà le cas sur un réseau Windows. Sinon, demandez au service informatique d'ajouter une entrée DNS `pie-maint` qui pointe vers l'adresse IP du serveur.

## 6. Sauvegardes

- Une sauvegarde automatique a lieu **chaque nuit à 2 h** dans `BACKUP_DIR`. Elle contient la base (`micromaint_AAAA-MM-JJ_HHMM.dump`) et les fichiers joints. Elle est conservée 30 jours.
- Sauvegarde immédiate :
  `docker compose -f docker/compose.yml exec backup sh /backup.sh`
- **Restaurer** une sauvegarde (cela remplace toutes les données actuelles) :

  ```bash
  docker compose -f docker/compose.yml stop app
  docker compose -f docker/compose.yml exec -T db pg_restore -U micromaint -d micromaint --clean --if-exists < docker/backups/micromaint_AAAA-MM-JJ_HHMM.dump
  docker compose -f docker/compose.yml start app
  ```

Vérifiez de temps en temps qu'une restauration fonctionne, par exemple sur un autre PC.

## 7. Mettre à jour Micromaint

```bash
git pull
docker compose -f docker/compose.yml --env-file docker/.env up -d --build
```

La base est mise à jour automatiquement au démarrage. Faites d'abord une sauvegarde immédiate (voir ci-dessus).

## 8. En cas de problème

| symptôme | à vérifier |
| --- | --- |
| La page ne s'ouvre pas | `docker compose -f docker/compose.yml ps` : les quatre services doivent être « running » ou « healthy ». |
| « Une erreur est survenue » | `docker compose -f docker/compose.yml logs app --tail 100` |
| Mot de passe admin perdu | Un autre administrateur peut le changer dans Paramétrage → Utilisateurs. |
