# Walloo24

Plateforme de distribution d'assurance. Lot 1 : squelette, IAM, organisation, catalogue, tarification et simulation Auto. Le plan est dans [`docs/PLAN.md`](docs/PLAN.md), les choix de stack dans [`docs/adr/`](docs/adr/) et les hypothèses à confirmer dans [`docs/questions-ouvertes.md`](docs/questions-ouvertes.md).

## Démarrer en local

Prérequis : Docker avec Compose v2. Pour développer le backend hors Docker : Java 21 et Maven 3.9.

```bash
cp .env.example .env          # puis changer les deux mots de passe
docker compose up --build
curl http://localhost:8080/actuator/health   # {"status":"UP",...}
```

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
| `docker-compose.yml` | PostgreSQL 16 et backend. Le back office web arrivera en T11 |
| `.github/workflows/ci.yml` | Build Maven complet, puis `docker compose up` et contrôle de `/actuator/health` |
| `docs/` | Documents de référence (non modifiés), plan, ADR, questions ouvertes |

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

## État des tâches

| Tâche | État | Vérifié dans cette session | Reste à vérifier (Maven Central, Docker ou CI nécessaires) |
|---|---|---|---|
| T1 Squelette | écrit | Migration V1 et script d'init rejoués sur PostgreSQL 16 : le rôle applicatif fait du DML sur une table créée après coup, ne peut pas créer de table, et l'absence du rôle bloque la migration. YAML et `pom.xml` bien formés ; `package-info` compilés | `mvn verify` (`ModularityTest`, `DemarrageIT`), `docker compose up`, CI verte |

L'environnement où ce code a été écrit n'avait accès ni à Maven Central, ni à npm, ni à Docker (voir `docs/PLAN.md` §2). Le premier `mvn verify` se fera en CI ou sur une machine connectée.
