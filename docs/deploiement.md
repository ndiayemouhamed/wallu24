# Mise en ligne sur un VPS OVH

Un seul serveur fait tout tourner : Caddy (HTTPS), site vitrine, back office, application mobile en version web, backend, PostgreSQL et stockage des logos.
Les images sont construites par GitHub ; après chaque fusion sur `main` dont la CI est verte, le workflow
**Déploiement** met le serveur à jour tout seul. Personne n'a besoin de se connecter au serveur ensuite.

| Adresse | Rôle |
|---|---|
| `https://<domaine>` | Site vitrine (landing page) ; `www.<domaine>` y redirige |
| `https://bo.<domaine>` | Back office |
| `https://app.<domaine>` | Application mobile, version web : s'ouvre dans le navigateur du téléphone, sans installation |
| `https://api.<domaine>` | API publique (application mobile) |

## Ce qu'il faut une seule fois (environ 15 minutes)

### 1. Commander le serveur et le domaine chez OVHcloud

- **VPS-2** (4 vCores, 8 Go), sans engagement, système **Ubuntu 24.04** sans application, localisation France
  (Gravelines ou Strasbourg). Aucune option en plus : la sauvegarde quotidienne est incluse.
- Un **nom de domaine**, par exemple `walloo24.com`.
- OVH envoie par e-mail l'**adresse IP** du serveur, l'utilisateur (`ubuntu`) et son mot de passe.

### 2. Faire pointer le domaine vers le serveur

Espace client OVH > *Web Cloud* > *Noms de domaine* > le domaine > *Zone DNS* > *Ajouter une entrée* > **A** :

| Sous-domaine | Cible |
|---|---|
| *(vide : le domaine nu)* | adresse IP du serveur |
| `www` | adresse IP du serveur |
| `bo` | adresse IP du serveur |
| `app` | adresse IP du serveur |
| `api` | adresse IP du serveur |

La prise en compte prend de quelques minutes à quelques heures.

### 3. Préparer le serveur

Depuis un terminal (PowerShell sous Windows, Terminal sur Mac) :

```bash
ssh ubuntu@ADRESSE_IP
```

Saisir le mot de passe reçu d'OVH, puis lancer (en remplaçant le domaine et l'e-mail) :

```bash
curl -fsSL https://raw.githubusercontent.com/ndiayemouhamed/wallu24/main/deploy/installer-serveur.sh \
  | sudo bash -s -- walloo24.com contact@walloo24.com
```

Le script installe Docker, le pare-feu (SSH, HTTP et HTTPS seulement), les mises à jour de sécurité
automatiques et la sauvegarde quotidienne. Il génère tous les mots de passe dans `/opt/walloo24/.env`, qui ne
quitte jamais le serveur. Il affiche à la fin :

- les **3 secrets** à coller dans GitHub (étape 4) ;
- le **login et le mot de passe de l'administrateur** du back office, une seule fois : les noter.

### 4. Donner l'accès à GitHub

Sur GitHub, dépôt `wallu24` > **Settings** > **Environments** > **New environment** : `production`.
Dans cet environnement, **Add environment secret**, trois fois, avec les valeurs affichées par le script :

| Nom | Valeur |
|---|---|
| `SERVEUR_HOTE` | l'adresse IP |
| `SERVEUR_EMPREINTE` | la ligne qui commence par l'adresse IP puis `ssh-ed25519` |
| `SERVEUR_CLE_SSH` | tout le bloc de `-----BEGIN OPENSSH PRIVATE KEY-----` à `-----END OPENSSH PRIVATE KEY-----` |

### 5. Premier déploiement

GitHub > **Actions** > **Déploiement** > **Run workflow**. Environ 5 minutes plus tard, le back office répond
sur `https://bo.<domaine>` et l'application sur `https://app.<domaine>`. Les déploiements suivants sont automatiques.

## Préproduction (recette)

Chaque merge sur `main` passe d'abord par la **préproduction**, sur le même serveur : back office
`https://recette-bo.<domaine>`, application `https://recette-app.<domaine>`, API `https://recette-api.<domaine>`.
Base, stockage et secrets séparés de la production ; codes d'inscription affichés à l'écran, paiements
simulés, attestations « démonstration ». Même compte administrateur que la production. Pages non indexées.

Mise en place (une fois) :

1. **DNS** : trois enregistrements **A** vers l'adresse IP du serveur : `recette-bo`, `recette-app`, `recette-api`.
2. **GitHub** > Settings > Environments > **New environment** : `recette`, avec les **mêmes 3 secrets** que
   `production` (`SERVEUR_HOTE`, `SERVEUR_EMPREINTE`, `SERVEUR_CLE_SSH`).
3. **Validation avant production** : Environments > `production` > **Required reviewers** > soi-même.
   La production (serveur et mise à jour silencieuse de l'application) attend alors un clic sur
   **Review deployments** > **Approve** dans Actions > Déploiement, après avoir vérifié la recette.
   Sans relecteur, la production suit la recette sans attendre.

Tant que l'environnement `recette` n'a pas ses secrets, l'étape est sautée et la production est mise à jour
comme avant. Fichiers sur le serveur : `/opt/walloo24/recette` (`.env` généré au premier passage).

## Supervision et alertes

Grafana sur `https://supervision.<domaine>` (entrée DNS **A** `supervision` vers l'adresse IP du serveur),
avec le même identifiant et mot de passe que l'administrateur du back office.

- **Tableau de bord « Walloo24 — vue d'ensemble »** : sites en ligne, requêtes et temps de réponse,
  mémoire, disque, âge de la dernière sauvegarde, certificats, erreurs dans les journaux.
- **Journaux** de tous les conteneurs (production et recette), 14 jours : menu *Explore* > Loki,
  par exemple `{projet="walloo24", service="backend"}`.
- **Alertes par e-mail** à `ALERTE_EMAIL` (par défaut l'adresse `ACME_EMAIL`), par le SMTP du `.env` :
  site injoignable 5 min, certificat à moins de 14 jours, backend muet, erreurs 5xx, disque > 85 %,
  mémoire < 10 %, aucune sauvegarde réussie depuis 26 h. Règles dans `deploy/supervision/grafana/alerting`.
- Sans SMTP configuré (section « Par e-mail » ci-dessous), les alertes s'affichent dans Grafana mais
  ne partent pas.

`supervision.sh` (lancé à chaque déploiement) complète `.env` : `WALLOO_METRIQUES_MOT_DE_PASSE`
(accès de Prometheus à `/actuator/prometheus`, refusé à tout autre), `DOMAINE_SUPERVISION`, `ALERTE_EMAIL`.
Pour changer le destinataire : modifier `ALERTE_EMAIL` dans `.env`, puis `docker compose up -d grafana`.

## Sentry (erreurs des applications)

Les erreurs du backend, du back office et de l'application (installée et web) partent vers Sentry,
avec l'environnement (`production` ou `recette`) et la version déployée. **Tant qu'aucun DSN n'est
renseigné, rien n'est envoyé** (c'est le cas en développement, dans les tests et en CI).
Aucune donnée personnelle : ni utilisateur ni adresse IP, ni cookies, en-têtes, corps ou paramètres
des requêtes ; numéros de téléphone, plaques, châssis, pièces, e-mails et jetons sont masqués
(`FiltreSentry` côté backend, `sentry.ts` côté back office, `filtreSentry.ts` côté application) ;
les paramètres des adresses (`?q=…`) sont retirés, y compris des changements de page. Le détail des
erreurs PostgreSQL, qui recopie la ligne refusée, n'est pas demandé au pilote (`logServerErrorDetail`).
UUID, dates et heures restent lisibles. Les textes sont coupés à 8 000 caractères avant masquage
(« … [tronqué] »). Les trois filtres sont testés sur le même jeu de cas,
[`docs/sentry/cas-masquage.json`](sentry/cas-masquage.json) : toute nouvelle règle s'y ajoute.
Côté backend, seuls les journaux de niveau ERROR et les erreurs inattendues remontent.

À faire une fois, après la fusion :

1. Sur [sentry.io](https://sentry.io), créer l'organisation (région **EU** conseillée), puis **3 projets** :
   `walloo24-backend` (plateforme *Spring Boot*), `walloo24-backoffice` (*React*) et
   `walloo24-mobile` (*React Native*). Chacun affiche un **DSN** (`https://…@o….ingest….sentry.io/…`).
2. Dans chaque projet, *Settings* > *Security & Privacy* : cocher **Data Scrubber**,
   **Use Default Scrubbers** et **Prevent Storing of IP Addresses** (seconde protection).
3. Sur le serveur, ajouter à `/opt/walloo24/.env` (la préproduction les reprend au déploiement suivant) :
   ```
   SENTRY_DSN_BACKEND=DSN du projet walloo24-backend
   SENTRY_DSN_BACKOFFICE=DSN du projet walloo24-backoffice
   SENTRY_DSN_MOBILE=DSN du projet walloo24-mobile
   ```
   puis `cd /opt/walloo24 && docker compose up -d backend backoffice mobile-web` (ou attendre le
   prochain déploiement).
4. **Application installée** (APK, mises à jour silencieuses) : sur [expo.dev](https://expo.dev), projet
   walloo24 > *Environment variables* > *Add variable* : `EXPO_PUBLIC_SENTRY_DSN` = DSN du projet
   `walloo24-mobile`, visibilité *Plain text*, environnements **production** et **preview**. Elle est prise
   à la construction suivante de l'APK et à la mise à jour silencieuse suivante.
   Le SDK Sentry étant un module natif, seuls les APK construits après cette fusion envoient les erreurs.
5. Vérifier : `curl https://bo.<domaine>/sentry.json` affiche le DSN et `"environment":"production"`.
   Une erreur provoquée apparaît en quelques secondes dans le projet, filtrable par environnement.

Pour couper : vider la variable, puis `docker compose up -d` (serveur) ou supprimer la variable sur
expo.dev. Les piles d'appels de l'application installée restent minifiées tant que l'envoi des
*source maps* n'est pas configuré (option `disableAutoUpload` du plugin dans `mobile/app.json`).

## Au quotidien

- **Mettre à jour** : fusionner sur `main`. Le workflow Déploiement suit la CI et s'arrête si elle échoue :
  préproduction d'abord, puis production (après approbation si un relecteur est défini).
- **Revenir à une version** : Actions > Déploiement > relancer l'exécution d'une version précédente
  (*Re-run all jobs*).
- **Sauvegardes** : chaque nuit à 2 h 17, base et logos dans `/opt/walloo24/sauvegardes` (14 jours), plus la
  sauvegarde du disque entier faite par OVH, plus une copie chiffrée hors du serveur si elle est configurée
  (voir [Copie des sauvegardes hors du serveur](#copie-des-sauvegardes-hors-du-serveur)).
- **Restaurer la base** :
  ```bash
  cd /opt/walloo24
  docker compose exec -T postgres pg_restore -U walloo_owner -d walloo --clean --if-exists < sauvegardes/base-AAAA-MM-JJ-HHMM.dump
  ```
- **Voir les journaux** : `cd /opt/walloo24 && docker compose logs --tail 100 backend`.

## Codes d'inscription pendant les essais

**Le plus simple, mode démonstration** : ajouter `WALLOO_CODES_CANAL=demo` à `/opt/walloo24/.env`, puis
`cd /opt/walloo24 && docker compose up -d backend`. L'application affiche alors le code sur l'écran
« Code reçu », avec un bouton « Remplir ». Rien n'est envoyé : n'importe qui peut créer un compte avec
n'importe quel numéro. À retirer avant l'ouverture au public.

### Par e-mail (Gmail)

Par défaut, les codes d'inscription sont écrits dans le journal du serveur
(`docker compose logs backend | grep "Code non envoyé"`). Pour les recevoir par e-mail :

1. Sur le compte Google qui enverra les codes, activer la **validation en deux étapes**, puis créer un
   **mot de passe d'application** (Compte Google > Sécurité > Mots de passe des applications).
2. Sur le serveur, ajouter à `/opt/walloo24/.env` (en remplaçant les valeurs) :
   ```
   WALLOO_CODES_CANAL=email
   WALLOO_CODES_EMAIL_TEST=equipe@exemple.com
   SMTP_HOTE=smtp.gmail.com
   SMTP_PORT=587
   SMTP_UTILISATEUR=adresse.qui.envoie@gmail.com
   SMTP_MOT_DE_PASSE=le mot de passe d'application (16 lettres)
   ```
3. Relancer le backend : `cd /opt/walloo24 && docker compose up -d backend`.

Le code part à l'adresse du client s'il l'a donnée, sinon à `WALLOO_CODES_EMAIL_TEST`. Si Gmail refuse
l'envoi, le code est écrit dans le journal et l'essai continue. Avant l'ouverture au public : WhatsApp et
SMS (questions-ouvertes I4).

## Copie des sauvegardes hors du serveur

Si le serveur est perdu, les sauvegardes locales le sont aussi. Chaque nuit, `sauvegarder.sh` peut en envoyer
une copie **chiffrée** (rclone crypt : contenu et noms de fichiers illisibles sans la phrase de chiffrement)
vers un stockage compatible S3 chez un autre fournisseur, la **relire** pour vérifier qu'elle se restaure,
et garder 90 jours. En cas d'échec, un e-mail part à `ALERTE_EMAIL`.

1. Créer un seau (bucket) privé chez un fournisseur S3 hors OVH (Backblaze B2, Scaleway, Cloudflare R2…),
   puis une clé d'accès limitée à ce seau (lecture, écriture, suppression).
2. Ajouter à `/opt/walloo24/.env` (en remplaçant les valeurs) :
   ```
   SAUVEGARDE_S3_ADRESSE=https://s3.eu-central-003.backblazeb2.com
   SAUVEGARDE_S3_REGION=eu-central-003
   SAUVEGARDE_S3_SEAU=walloo24-sauvegardes
   SAUVEGARDE_S3_CLE_ACCES=identifiant de la clé
   SAUVEGARDE_S3_CLE_SECRETE=clé secrète
   SAUVEGARDE_PHRASE_CHIFFREMENT=une longue phrase, à garder aussi hors du serveur (gestionnaire de mots de passe)
   SAUVEGARDE_S3_JOURS=90
   ALERTE_EMAIL=equipe@exemple.com
   ```
   L'alerte utilise le SMTP déjà décrit plus haut (`SMTP_*`).
3. Essayer tout de suite : `sudo -u deploiement /opt/walloo24/sauvegarder.sh`. La fin affiche
   « Copie chiffrée envoyée et relue ».

**Sans la phrase de chiffrement, la copie distante est inutilisable.** La noter hors du serveur.

Restaurer depuis le stockage S3 (serveur neuf, après `installer-serveur.sh` et le `.env` ci-dessus) :
```bash
cd /opt/walloo24 && set -a && . ./.env && set +a
export RCLONE_CONFIG_DISTANT_TYPE=s3 RCLONE_CONFIG_DISTANT_PROVIDER=Other \
  RCLONE_CONFIG_DISTANT_ENDPOINT="$SAUVEGARDE_S3_ADRESSE" RCLONE_CONFIG_DISTANT_REGION="$SAUVEGARDE_S3_REGION" \
  RCLONE_CONFIG_DISTANT_ACCESS_KEY_ID="$SAUVEGARDE_S3_CLE_ACCES" RCLONE_CONFIG_DISTANT_SECRET_ACCESS_KEY="$SAUVEGARDE_S3_CLE_SECRETE" \
  RCLONE_CONFIG_CHIFFRE_TYPE=crypt RCLONE_CONFIG_CHIFFRE_REMOTE="distant:$SAUVEGARDE_S3_SEAU/walloo24"
export RCLONE_CONFIG_CHIFFRE_PASSWORD=$(printf '%s' "$SAUVEGARDE_PHRASE_CHIFFREMENT" | docker run --rm -i rclone/rclone:1.71 obscure -)
R="docker run --rm -v $PWD/sauvegardes:/data -e RCLONE_CONFIG_DISTANT_TYPE -e RCLONE_CONFIG_DISTANT_PROVIDER \
  -e RCLONE_CONFIG_DISTANT_ENDPOINT -e RCLONE_CONFIG_DISTANT_REGION -e RCLONE_CONFIG_DISTANT_ACCESS_KEY_ID \
  -e RCLONE_CONFIG_DISTANT_SECRET_ACCESS_KEY -e RCLONE_CONFIG_CHIFFRE_TYPE -e RCLONE_CONFIG_CHIFFRE_REMOTE \
  -e RCLONE_CONFIG_CHIFFRE_PASSWORD rclone/rclone:1.71"
$R lsf chiffre:                                   # liste des sauvegardes, noms en clair
$R copy chiffre:base-AAAA-MM-JJ-HHMM.dump /data   # puis « Restaurer la base » ci-dessus
```

## Sécurité

- Seul Caddy est exposé (ports 80 et 443) ; la base, le stockage et le backend ne sont joignables que depuis
  les conteneurs.
- GitHub se connecte avec une clé dédiée (utilisateur `deploiement`) et vérifie l'empreinte du serveur.
- Les mots de passe sont générés sur le serveur et n'apparaissent ni dans GitHub ni dans le dépôt.
- Si la clé de déploiement fuite : relancer le script d'installation (il en génère une nouvelle, sans toucher
  aux mots de passe) et remplacer les 3 secrets.
