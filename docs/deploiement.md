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

## Au quotidien

- **Mettre à jour** : fusionner sur `main`. Le workflow Déploiement suit la CI et s'arrête si elle échoue.
- **Revenir à une version** : Actions > Déploiement > relancer l'exécution d'une version précédente
  (*Re-run all jobs*).
- **Sauvegardes** : chaque nuit à 2 h 17, base et logos dans `/opt/walloo24/sauvegardes` (14 jours), plus la
  sauvegarde du disque entier faite par OVH.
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

## Sécurité

- Seul Caddy est exposé (ports 80 et 443) ; la base, le stockage et le backend ne sont joignables que depuis
  les conteneurs.
- GitHub se connecte avec une clé dédiée (utilisateur `deploiement`) et vérifie l'empreinte du serveur.
- Les mots de passe sont générés sur le serveur et n'apparaissent ni dans GitHub ni dans le dépôt.
- Si la clé de déploiement fuite : relancer le script d'installation (il en génère une nouvelle, sans toucher
  aux mots de passe) et remplacer les 3 secrets.
