# Walloo24

Plateforme de distribution d'assurance. Lot 1 : squelette, IAM, organisation, catalogue, tarification et simulation Auto. Le plan est dans [`docs/PLAN.md`](docs/PLAN.md), les choix de stack dans [`docs/adr/`](docs/adr/) et les hypothèses à confirmer dans [`docs/questions-ouvertes.md`](docs/questions-ouvertes.md).

## Démarrer en local

Prérequis : Docker avec Compose v2. Pour développer hors Docker : Java 21 et Maven 3.9 (backend), Node 22 (back office, mobile).

```bash
cp .env.example .env          # puis remplacer toutes les valeurs « change-moi »
docker compose up --build
curl http://localhost:8080/actuator/health   # {"status":"UP",...}
```

Back office : http://localhost:8081, avec le compte `WALLOO_ADMIN_LOGIN` / `WALLOO_ADMIN_MOT_DE_PASSE` du `.env`. Application mobile, version web : http://localhost:8082. Site vitrine : http://localhost:8083.

### Développer le back office

```bash
cd web-backoffice
npm ci
npm run dev        # http://localhost:5173, /api relayé vers le backend sur :8080
npm test           # Vitest + Testing Library
npm run e2e        # Playwright sur la pile docker compose (BASE_URL, par défaut http://127.0.0.1:8081)
npm run api        # régénère src/api/schema.d.ts après une modification de api/openapi.yaml
```

### Développer l'application mobile

Expo (React Native), Android en priorité. Sur le téléphone, installer **Expo Go** puis :

```bash
cd mobile
npm ci
EXPO_PUBLIC_API_URL=http://<IP-du-poste>:8080 npx expo start   # scanner le QR code avec Expo Go
npm test           # Jest + Testing Library
npm run api        # régénère src/api/schema.d.ts après une modification de api/openapi.yaml
```

`EXPO_PUBLIC_API_URL` est l'adresse du backend vue depuis le téléphone (`https://api.<domaine>` en production). Sans backend joignable, l'application affiche « Pas de connexion internet ».

Variables de `.env` :

| Variable | Rôle |
|---|---|
| `WALLOO_DB_OWNER_PASSWORD`, `WALLOO_DB_APP_PASSWORD` | Mots de passe des deux rôles PostgreSQL |
| `WALLOO_JWT_SECRET` | Clé de signature des jetons, 32 caractères minimum (`openssl rand -base64 48`) |
| `WALLOO_ADMIN_LOGIN`, `WALLOO_ADMIN_MOT_DE_PASSE` | Premier compte `ADMIN_PLATEFORME`, créé au démarrage s'il n'existe pas (mot de passe : 12 caractères minimum) |
| `WALLOO_S3_CLE_ACCES`, `WALLOO_S3_CLE_SECRETE` | Stockage S3 local des logos (image `cgr.dev/chainguard/minio`) |
| `SENTRY_DSN_BACKEND`, `SENTRY_DSN_BACKOFFICE`, `SENTRY_DSN_MOBILE` | Erreurs vers Sentry ; vides par défaut : rien n'est envoyé ([docs/deploiement.md](docs/deploiement.md#sentry-erreurs-des-applications)) |

Au démarrage, l'application charge les référentiels de `docs/` (droits, catalogue, barèmes RC, règles des garanties) après les avoir contrôlés ; une incohérence empêche le démarrage.

Les offres des compagnies (garanties accordées, barèmes RC, règles des garanties, taxes et frais) sont des **données fictives de démonstration** : AXA, NSIA et ALLIANZ accordent les 6 garanties Auto, avec des frais calqués sur `Decomposition_prime_AUTO.docx`. Les assureurs saisiront les leurs dans le back office.

### Mise en ligne

Un VPS OVH fait tout tourner (Caddy en HTTPS, back office, application mobile en version web sur `app.<domaine>`, backend, base, stockage) ; GitHub le met à jour après chaque fusion sur `main`. Procédure pas à pas : [docs/deploiement.md](docs/deploiement.md). L'application installée se met à jour seule (EAS Update) ; feature flags et notes de version : [docs/mises-a-jour.md](docs/mises-a-jour.md).

### Essayer l'API

```bash
API=http://localhost:8080

# Catalogue et simulation : publics
curl $API/branches
curl $API/branches/1/garanties
curl -X POST $API/simulations/auto -H 'Content-Type: application/json' -d '{
  "vehicule": {"categorie": 1, "energie": "ESSENCE", "puissanceFiscaleCv": 8, "remorque": false,
               "nombrePlaces": 5, "valeurNeuve": 9000000, "valeurDeclaree": 6000000},
  "garanties": ["RC", "VOL", "BDG"], "dureeMois": 12, "dateDebut": "'$(date +%F)'"}'

# Connexion de l'administrateur initial, puis routes protégées
JETON=$(curl -s -X POST $API/auth/login -H 'Content-Type: application/json' \
  -d '{"type":"LOGIN_MOT_DE_PASSE","login":"<WALLOO_ADMIN_LOGIN>","motDePasse":"<WALLOO_ADMIN_MOT_DE_PASSE>"}' \
  | sed -E 's/.*"accessToken":"([^"]+)".*/\1/')
curl $API/me -H "Authorization: Bearer $JETON"
curl $API/operateurs -H "Authorization: Bearer $JETON"
```

Le contrat complet (requêtes, réponses, erreurs) est dans [`api/openapi.yaml`](api/openapi.yaml).

Build et tests du backend (les tests `*IT` lancent un PostgreSQL avec Testcontainers, donc Docker doit tourner) :

```bash
cd backend
mvn verify
```

## Structure

| Chemin | Contenu |
|---|---|
| `backend/` | Spring Boot 4.1, Java 21. Un package par module sous `sn.walloo` : `common`, `iam`, `organisation`, `catalogue`, `pricing`, `simulation` |
| `backend/src/main/resources/db/migration/` | Migrations Flyway, numérotées globalement : `V<n>__<module>_<objet>.sql` |
| `docker/postgres/init/` | Création du rôle applicatif au premier démarrage du volume |
| `mobile/` | Application Expo (React Native) : écrans V3 de la simulation, client API typé généré depuis `api/openapi.yaml` |
| `site-vitrine/` | Landing page publique, HTML et CSS statiques servis par nginx (http://localhost:8083) |
| `web-backoffice/` | Back office React, TypeScript, Vite. Client API typé, généré depuis `api/openapi.yaml` ; servi par nginx, qui relaie `/api` vers le backend |
| `docker-compose.yml` | PostgreSQL 16, stockage S3 (logos), backend (:8080), back office (:8081) et application mobile en version web (:8082) |
| `api/openapi.yaml` | Contrat de l'API, écrit avant le code (OpenAPI 3.1) |
| `api/codes-erreur.md` | Codes d'erreur stables et leur statut HTTP |
| `deploy/`, `.github/workflows/deploiement.yml` | Production : compose, Caddyfile, installation du serveur, sauvegarde, déploiement automatique |
| `.github/workflows/ci.yml` | Build Maven complet, lint du contrat, types, tests et build du back office, puis `docker compose up` et essais de bout en bout (API et back office) |
| `.claude/agents/` | Agents Claude Code du projet : `dev`, `qa`, `devops`, `securite` (lecture seule) |
| `docs/` | Documents de référence, plan, ADR, questions ouvertes. Les sources ne sont corrigées que sur décision du métier (C1, C4, C5) ; les autres défauts sont corrigés à la lecture et notés dans `questions-ouvertes.md` |

### Règles de modules

- Chaque module n'expose que son sous-package `api` (`@NamedInterface("api")`) ; l'implémentation va dans `internal`.
- Rien de public dans le package de base d'un module.
- `ModularityTest` vérifie ces deux règles avec Spring Modulith et ArchUnit ; une violation fait échouer le build.
- Un schéma PostgreSQL par module (`common`, `iam`, `organisation`, `catalogue`, `pricing`). Le module `simulation` n'a pas de données dans ce lot.

### Base de données : deux rôles

| Rôle | Utilisé par | Droits |
|---|---|---|
| propriétaire (`walloo_owner`) | Flyway uniquement (`SPRING_FLYWAY_USER`) | crée et modifie les tables |
| applicatif (`walloo_app`) | l'application (`WALLOO_DB_APP_USER`) | `SELECT`, `INSERT`, `UPDATE`, `DELETE` sur les tables des modules, aucun DDL |

La migration V1 refuse de s'exécuter si le rôle applicatif n'existe pas.

## Socle `common`

| Besoin | Utiliser | Ne pas utiliser |
|---|---|---|
| Heure, date du jour, lendemain | `Horloge` (fuseau `Africa/Dakar`) | `Instant.now()`, `LocalDate.now()` |
| Lire un fichier de `docs/` | `ChargeurJsonc` (`lire`, `lireSections`) | un parseur JSON direct : les fichiers ont des commentaires |
| Tracer une action | `JournalAudit.enregistrer(EvenementAudit.succes("MODULE.ACTION")...)` | une table d'audit propre au module |
| Stocker un fichier (logo…) | `StockageObjets` (mémoire en dev et tests, S3 en docker-compose) | le disque local |
| Connaître le compte de la requête | `iam.api.UtilisateurCourant.exiger()` (profils et permissions relus en base) | lire le JWT soi-même |

Le journal d'audit est en ajout seul : aucune API de modification, droits retirés au rôle applicatif, triggers qui refusent `UPDATE`, `DELETE` et `TRUNCATE` à tout le monde.

## Erreurs

Toute erreur est un Problem Details (RFC 9457) avec un `code` stable : voir [`api/codes-erreur.md`](api/codes-erreur.md). Dans le code, lever `ErreurMetier(CodeErreur.X, "détail")` ; le gestionnaire du module `common` fait le reste. Ajouter un code demande de modifier l'énumération, le contrat et le tableau : `CodeErreurContratTest` échoue sinon.

## État des tâches

| Tâche | Contenu | État |
|---|---|---|
| T1 à T3 | Squelette, contrat et erreurs, socle `common` | fusionné (PR #1) |
| T4 | Référentiel des droits : 9 profils, 44 rôles, 136 permissions | fusionné (PR #2) |
| T5 | Authentification : login PIN ou mot de passe, JWT, refresh avec rotation, `/me` | fusionné (PR #3) |
| T6 | Opérateurs et réseaux, cloisonnement, logos | fusionné (PR #4) |
| T7 | Catalogue chargé depuis `docs/catalogue`, lecture publique | fusionné (PR #5) |
| T8 | Barèmes RC NSIA et AXA, moteur RC | fusionné (PR #6) |
| T9 | Garanties hors RC, prorata, frais par compagnie | fusionné (PR #7) |
| T10 | `POST /simulations/auto`, limiteur de débit | fusionné (PR #8) |
| T13 (données) | Offres de démonstration des 3 compagnies, frais | fusionné (PR #10) |
| T11a | Back office : socle, connexion et session, menu selon les droits, nginx et docker compose | fusionné (PR #14) |
| T11b | Back office : opérateurs et réseaux, logo, parcours de bout en bout (Playwright) | fusionné (PR #16) |
| T12a | Mobile : socle Expo, accueil, branche, catégorie, voiture | PR en cours |
| T12b | Mobile : durée et formules, prix des assureurs, offre incomplète, aucune offre, garanties au choix | PR en cours |

Chaque PR passe le CI complet : build et tests Maven (unitaires et d'intégration avec Testcontainers), lint du contrat, types, tests et build du back office, démarrage `docker compose`.
