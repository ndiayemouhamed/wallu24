# Plan du lot 1 : squelette, IAM, organisation, catalogue, tarification, simulation Auto

Statut : **validé le 29/11/2026** avec deux changements : Spring Boot 4.1 (ADR 0001, révision 1) et la décision du §2. Hypothèses prudentes : voir `questions-ouvertes.md`. Décisions de stack : voir `adr/0001-stack-technique.md`.

## 1. Objectif
Un utilisateur peut se connecter, créer un opérateur et un réseau dans le back office, puis lancer une simulation Auto RC (véhicule de catégorie 1, 12 mois) depuis l'app mobile et voir les offres NSIA et AXA avec le détail par garantie.

## 2. Contrainte d'environnement (vérifiée le 29/11/2026)
Dans la session actuelle : Java 21 et Maven 3.9 sont installés, Node 22 aussi, mais **Maven Central et npm sont injoignables** et **le démon Docker ne tourne pas**. Conséquence : le code Java et React peut être écrit ici, mais **pas compilé, ni testé, ni lancé** tant que le réseau n'autorise pas les téléchargements de paquets. **Décision (29/11/2026)** : on écrit le code et on vérifie ici tout ce qui ne dépend pas d'un téléchargement (SQL sur le PostgreSQL 16 local, Java sans dépendance compilé avec `javac`, contrat OpenAPI, YAML). Les critères qui demandent Maven, Docker ou la CI sont marqués « non vérifié » dans le README jusqu'au premier build sur une machine connectée ou en CI.

## 3. Structure du dépôt
```
walloo24/
├── backend/                 # Maven, Spring Boot 4.1, Java 21
│   └── src/main/java/sn/walloo/
│       ├── common/          # erreurs Problem Details, audit, horloge, JSONC
│       ├── iam/             # comptes, login, JWT, profils/rôles/permissions
│       ├── organisation/    # opérateurs, réseaux, nœuds
│       ├── catalogue/       # branches, sous-branches, garanties, compagnies
│       ├── pricing/         # moteur de tarification (aucune dépendance web)
│       └── simulation/      # API de simulation, orchestre catalogue + pricing
├── web-backoffice/          # React, TypeScript, Vite
├── mobile/                  # React Native, Expo
├── api/openapi.yaml         # contrat, écrit avant le code
├── docs/                    # documents de référence, plan, ADR
├── docker-compose.yml       # postgres + backend + web
└── .github/workflows/ci.yml
```
Règle : un module n'importe que l'API publique d'un autre module (package `api`). Spring Modulith échoue le build sinon.

## 4. Modèle de données (un schéma PostgreSQL par module)
- **iam** : `account` (id UUID, operateur_id, phone unique, login unique, pin_hash, password_hash, statut, tentatives, verrouillé_jusqu'à), `profile`, `role`, `permission`, `profile_role`, `role_permission`, `account_profile`, `refresh_token` (hash, appareil, expire, révoqué).
- **common** : `audit_event` (journal partagé par tous les modules, en ajout seul : ni `UPDATE`, ni `DELETE`, ni `TRUNCATE`, par les droits et par des triggers).
- **organisation** : `operateur` (code unique, nom, adresse, ville, pays, contact, téléphone, email, ninéa, registre, site, statut), `reseau` (operateur_id, code, nom, taux_remuneration, …), `noeud` (reseau_id, parent_id, nom, adresse, …).
- **catalogue** : `branche`, `sous_branche`, `garantie`, `compagnie`, `compagnie_garantie` (granted).
- **pricing** : `tarif_rc` (compagnie, énergie, puissance_cv, remorque, montant_fcfa, version, valide_du, valide_au), `regle_garantie` (compagnie, garantie, catégorie, méthode, paramètres JSON, version, valide_du, valide_au).

Les montants sont des entiers FCFA. Les barèmes et règles sont des **données versionnées**, pas du code.

## 5. Moteur de tarification (module `pricing`)
Fonction pure : `(compagnie, véhicule, garanties choisies, durée, date) → offre avec détail`.
1. Valider les entrées (catégorie ayant un barème, durée de 1 à 12 mois, puissance ≥ 1 CV, date de début ≥ aujourd'hui, fuseau Africa/Dakar).
   Au-delà de 50 CV, le barème 50 CV s'applique (T4).
2. **RC** : recherche dans `tarif_rc` par (compagnie, énergie, puissance, remorque).
3. **Autres garanties** : méthode générique de la règle, parmi `MONTANT_FIXE`, `POURCENT_VALEUR_DECLAREE`, `POURCENT_VALEUR_ASSUREE`, `POURCENT_VALEUR_NEUVE`, `PLAGES_PUISSANCE`, `NOMBRE_PLACES`, avec `MIN`/`MAX` en option. Seules les méthodes présentes dans le classeur de calcul sont implémentées.
4. Appliquer la durée : prime annuelle × mois / 12 (T1). Arrondir chaque garantie à l'entier FCFA (`HALF_UP`), puis additionner.
5. Garantie non accordée par la compagnie : ligne `NON_ACCORDEE`, montant absent.
6. Ajouter les taxes et frais paramétrés pour la compagnie (aucun par défaut, T5) : `totalPrime` = `totalPrimeGaranties` + `totalFrais`.
Les tests de caractérisation lisent directement `tarif_auto_rc_nsia.json` et `tarif_auto_rc_axa.json` (500 lignes chacun, 5 énergies × 50 puissances × remorque O/N) : le moteur doit restituer chaque montant du fichier sans écart.

## 6. API (OpenAPI d'abord)
| Domaine | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /me` |
| Organisation | `GET/POST /operateurs`, `GET/PUT /operateurs/{id}`, `GET/POST /reseaux`, `GET/PUT /reseaux/{id}` (pagination, tri, filtre statut, recherche) |
| Catalogue | `GET /branches`, `GET /branches/{id}/garanties`, `GET /compagnies` |
| Simulation | `POST /simulations/auto` (public, limité en débit) |
Tous les droits sont vérifiés dans le module concerné, pas seulement à l'entrée.

## 7. Ordre des tâches
| # | Tâche | Critère de sortie |
|---|---|---|
| T1 | Squelette : Maven, Spring Boot, Modulith, Flyway, Docker Compose, CI | `docker compose up` démarre ; `/actuator/health` répond ; CI verte |
| T2 | Contrat `api/openapi.yaml` + erreurs RFC 9457 | Fichier validé ; codes d'erreur listés |
| T3 | `common` : chargeur JSONC, horloge injectable, audit append-only | Tests unitaires |
| T4 | IAM : seed des 9 profils, 44 rôles, 136 permissions (sources de `docs/rbac/` + corrections R2, R5 à R9, R13) ; test d'intégrité | Le test détecte les défauts des sources (`ANALYSE_ClIENT`, rôle sans profil, permissions orphelines) et valide le seed corrigé |
| T5 | IAM : login, JWT, refresh avec rotation, verrouillage, `GET /me` | Tests d'intégration (Testcontainers) |
| T6 | Organisation : opérateurs et réseaux, cloisonnement par opérateur | Un compte de l'opérateur A ne voit rien de l'opérateur B |
| T7 | Catalogue : seed depuis `docs/catalogue`, lecture | Branche absente si aucun produit actif |
| T8 | Pricing : barèmes RC NSIA et AXA en base, moteur RC | 1 000 lignes restituées sans écart |
| T9 | Pricing : garanties du classeur (Vol, Incendie, Bris de glace, Avance sur recours, Défense et recours = garantie générique `PJ`, voir `questions-ouvertes.md` C4) | Tests par méthode |
| T10 | Simulation : `POST /simulations/auto` | Réponse avec détail, erreurs `CATEGORIE_NON_SUPPORTEE`, `DATE_DEBUT_INVALIDE`, `GARANTIE_RC_OBLIGATOIRE`, … |
| T11 | Back office React : login, liste et création opérateurs et réseaux | Parcours de bout en bout |
| T12 | Mobile Expo : écran de simulation Auto (3 étapes) et résultat | Parcours de bout en bout |
| T13 | Données de démonstration, README de démarrage | Une nouvelle machine démarre en moins de 15 minutes |

Une branche et un commit par tâche, README mis à jour à chaque fois.

## 8. Tests
- Unitaires sur le moteur de tarification (cas limites : 1 et 50 CV, remorque, énergies, garantie non accordée).
- Intégration sur l'authentification, le verrouillage, la rotation des refresh tokens et le cloisonnement par opérateur (Testcontainers PostgreSQL).
- Contrat : le serveur est validé contre `openapi.yaml`.
- Interface : tests de composants sur les écrans de formulaire ; un test de parcours de bout en bout sur le back office.

## 9. Risques
| Risque | Parade |
|---|---|
| Barèmes et formules incomplets pour certaines garanties | Garanties « non disponibles » plutôt que devinées (`questions-ouvertes.md` T2, T7) |
| Environnement sans réseau pour les dépendances | Décision du §2 ; premier build complet en CI |
| Écart de stack (React) par rapport au document d'origine | ADR 0001, à valider |
| Données JSON invalides | Test d'intégrité au seed ; liste dans `docs/README.md` |

## 10. Hors périmètre
Paiement, compte crédit, contrats, documents, notifications réelles, force de vente, services et prestataires, marketing, reporting, import et export, données personnelles, hors-ligne mobile.
