# Questions ouvertes et hypothèses retenues

Règle : quand une règle est ambiguë ou « à définir » dans la spec, on retient l'**hypothèse la plus prudente** (celle qui n'invente rien, ne rend rien disponible par erreur et reste facile à changer), on la note ici, et on avance. Chaque ligne est confirmée par le métier. Statuts : `à confirmer` tant qu'il n'y a pas de réponse ; `validé` quand l'hypothèse est confirmée telle quelle ; `décidé` quand le métier a retenu une autre règle (la colonne « Hypothèse retenue » donne alors la décision) ; `résolu` quand le point est traité dans le code.

## Authentification et comptes

| # | Question | Hypothèse retenue | Source | Statut |
|---|---|---|---|---|
| A1 | La spec fait du couple téléphone + mot de passe la clé d'unicité, avec un mot de passe de 4 caractères. | **Unicité sur le téléphone seul.** Le secret est un PIN de 6 chiffres minimum, stocké haché (Argon2id), jamais comparé entre utilisateurs. | Spec, RGP1-0003 | validé (29/11/2026) |
| A2 | Verrouillage après erreurs ? | 3 échecs consécutifs : blocage 15 minutes, message neutre (sans dire si l'identifiant existe). Contrat (T2) : un compte bloqué ou inactif répond aussi `401 IDENTIFIANTS_INVALIDES`, avec un texte qui mentionne la possibilité d'un blocage temporaire. | Spec, page de connexion | validé (29/11/2026) |
| A3 | Le code SMS de validation (inscription) existe-t-il dans ce lot ? | **Non.** Interface `SmsGateway` avec une implémentation de test qui journalise le code. Pas d'envoi réel. | Spec, RGP1-0005 | validé (29/11/2026) |
| A4 | Identifiants du back office : login et mot de passe (maquette) ou téléphone + PIN ? | Back office : login + mot de passe (12 caractères minimum). Mobile : téléphone + PIN. Deux types d'identifiants sur le même compte. | Maquettes BO / spec | validé (29/11/2026) |
| A5 | Durée de vie des jetons ? | Access token 15 minutes, refresh token 7 jours avec rotation et révocation. | Doc d'architecture (15 à 30 min) | validé (29/11/2026) |

## Rôles et droits

| # | Question | Hypothèse retenue | Source | Statut |
|---|---|---|---|---|
| R1 | La spec prévoit des rôles créables par l'opérateur ; les JSON les marquent tous `locked: true`. | Les 9 profils, les rôles et les permissions sont **chargés en lecture seule** depuis `docs/rbac/`, avec les corrections R2, R5 à R9 et R13 appliquées au seed (soit 44 rôles et 136 permissions). Pas d'écran de création de rôle dans ce lot. | rbac/roles.json | validé (29/11/2026) |
| R2 | Le profil `CLIENT` référence `ANALYSE_ClIENT`, qui n'existe pas (le rôle réel est `ANALYSE_CLIENT`, utilisé par aucun profil). | Le chargeur **rejette** les références inconnues et le test d'intégrité des données échoue. On corrige dans le seed (`ANALYSE_CLIENT`) et on le signale ici. | rbac/profiles.json | validé (29/11/2026) |
| R3 | Rôles quasi doublons (`PILOTER_CONTRAT` / `PILOTER_CONTRATS`, `OP_CONTRAT` / `PILOTER_OP_CONTRATS`). | **Conservés distincts.** La cartographie fonctionnelle les place des deux côtés : « Piloter **ces** contrats » et « Piloter les Op d'un Contrat » en front office Client, « Piloter **les** contrats » et « Piloter les Op d'un contrat » en back office Opérateur ; leurs permissions ne se recoupent pas. La fusion décidée le 29/11/2026 est annulée. | rbac/roles.json, CARTOGRAPHIE_FONCTIONNELLE.xls | décidé (30/11/2026) |
| R4 | Cloisonnement entre opérateurs. | Toute donnée métier porte un `operateur_id`. Tout accès est filtré par l'opérateur de l'utilisateur connecté, sauf profil `ADMIN_PLATEFORME`. | Spec (1 à N opérateurs) | validé (29/11/2026) |
| R5 | Le rôle `PILOTER_DEMANDES_SERVICES` (recevoir, rediriger vers un prestataire, demander ses disponibilités, clôturer) n'est attribué à aucun profil, alors que la cartographie le place côté Opérateur. | Ajouté aux profils `ADMIN_OPERATEUR`, `GESTIONNAIRE_OPERATEUR` et `ADMIN_PLATEFORME` dans le seed (T4). | CARTOGRAPHIE_FONCTIONNELLE.xls, rbac/ | décidé (30/11/2026) |
| R6 | Permissions 21c2 « Lire les messages du réseau », 21c5 « Alertes de fin de contrat pour les clients de son réseau », 21c6 « Code de sécurité quand le service est généré par un vendeur » : dans aucun rôle, alors que la cartographie les place en « Communication Réseau ». | Rangées dans les rôles de communication réseau (T4) : 21c2, 21c5 et 21c6 dans `COMMUNICATION_VENDEUR`, `COMMUNICATION_GERANT` et `COMMUNICATION_MANAGER_RESEAU`. | CARTOGRAPHIE_FONCTIONNELLE.xls, rbac/ | décidé (30/11/2026) |
| R7 | Permission 32c « Débiter son compte crédit à la validation d'un contrat pour un client de son réseau » rangée dans `DEMANDE_SERVICE` (rôle client), alors que la cartographie la place dans « Gérer un compte de crédit » côté réseau. | Déplacée de `DEMANDE_SERVICE` vers `COMPTE_CREDIT` (T4). | CARTOGRAPHIE_FONCTIONNELLE.xls, rbac/ | décidé (30/11/2026) |
| R8 | « Administrer les langues » (cartographie, Opérateur / Administrer les comptes) n'existe pas comme permission ; `ADMINISTRATION_COMPTES_ADMIN_PL` contient à la place 03q « Langue » (choix de langue de l'utilisateur). | Nouvelle permission « Administrer les langues » ajoutée à `ADMINISTRATION_COMPTES_ADMIN_PL` ; 03q retirée de ce rôle (T4). Total : 136 permissions. | CARTOGRAPHIE_FONCTIONNELLE.xls, rbac/ | décidé (30/11/2026) |
| R9 | Les profils réseau (`VENDEUR`, `GERANT`, `MANAGER_RESEAU`) reçoivent tout `ADMINISTRATION_COMPTE_UTILISATEUR` (créer, désactiver son compte, parrainer, régime fiscal…) alors que la cartographie ne prévoit que « Modifier son compte vendeur ». | Ces profils ne gardent que 06v « Modifier son compte vendeur » (T4), via un nouveau rôle `ADMINISTRATION_COMPTE_VENDEUR` « Administrer son compte vendeur » qui remplace pour eux `ADMINISTRATION_COMPTE_UTILISATEUR`. | CARTOGRAPHIE_FONCTIONNELLE.xls, rbac/ | décidé (30/11/2026) |
| R10 | Rôles client aux permissions identiques : `OBJETS_ASSURES` = `OBJETS_A_ASSURER`, `COMMUNICATION_CLIENT` = `MARKETING_PROMO_CLIENT`, `ANALYSE_CLIENT` = `REPORTING_CLIENT` (une seule colonne dans la cartographie). | Conservés tels quels, sans effet sur les droits. | CARTOGRAPHIE_FONCTIONNELLE.xls, rbac/ | validé (30/11/2026) |
| R11 | La cartographie ne distingue que « Opérateur / Administrateur Plateforme » ; les fichiers en font 4 profils, dont `ADMIN_OPERATEUR` et `GESTIONNAIRE_OPERATEUR` strictement identiques, et `ADMIN` absent de la cartographie. | Conservés tels quels ; le gestionnaire pourra être restreint plus tard. | CARTOGRAPHIE_FONCTIONNELLE.xls, rbac/ | validé (30/11/2026) |
| R12 | `ADMIN_OPERATEUR` a « Gérer les Comptes Opérateurs » (48gco). | Limité à son propre opérateur par le cloisonnement (R4) ; seul `ADMIN_PLATEFORME` agit sur tous les opérateurs. | CARTOGRAPHIE_FONCTIONNELLE.xls, rbac/ | décidé (30/11/2026) |
| R13 | Le rôle `COMPTE_CREDIT` est partagé par le Client et les profils réseau. Après R7, le Client y reçoit donc aussi 32c « Débiter son compte crédit à la validation d'un contrat **pour un client de son réseau** » et 29q « Administrer son compte de crédit (Crédit/débit) », deux fonctions que la cartographie réserve au réseau. | **Scindé** (correction R13 du seed, T4) : `COMPTE_CREDIT_CLIENT` (17q, 18c, 18q) pour le Client, `COMPTE_CREDIT_RESEAU` (29q, 18c, 18q, 32c) pour `VENDEUR`, `GERANT` et `MANAGER_RESEAU` ; `COMPTE_CREDIT` n'est plus chargé. Total : 44 rôles. | CARTOGRAPHIE_FONCTIONNELLE.xls, rbac/roles.json | résolu (30/11/2026) |

## Organisation et identifiants

| # | Question | Hypothèse retenue | Source | Statut |
|---|---|---|---|---|
| O1 | Format de l'identifiant opérateur (`SN-WALLOO-0001`) vs. numéros 1, 2, 3 dans les maquettes. | Code généré `codePays-NOM-4chiffres`, unique, non modifiable. L'`id` technique reste un UUID. | Validation-attributs | validé (29/11/2026) |
| O2 | Ninéa et registre du commerce sur chaque réseau alors que l'opérateur les porte déjà (question posée dans la feuille). | Champs **facultatifs** sur le réseau, obligatoires sur l'opérateur. | Validation-attributs | validé (29/11/2026) |
| O3 | Utilité et plage du « taux de rémunération sur les frais de transaction ». | Champ stocké (0 à 100 %, 2 décimales), **sans aucun calcul** dans ce lot. | Spec, feuille Réseau | validé (29/11/2026) |
| O4 | Nombre de gestionnaires par opérateur. | Illimité. | Validation-attributs | validé (29/11/2026) |
| O5 | Site web : obligatoire ou non ? | Facultatif (la feuille dit les deux). Même règle pour le réseau, que la feuille marque obligatoire. | Validation-attributs | validé (29/11/2026) |
| O6 | Format de l'« ID Réseau » (unique, obligatoire, sans format). | Saisi à la création, unique sur la plateforme, non modifiable, majuscules, chiffres et tirets (2 à 30 caractères). | Validation-attributs, feuille Réseau | validé (29/11/2026) |
| O7 | Logo de l'opérateur et du réseau (obligatoire pour le réseau). | **Inclus dans le lot.** Stockage objet compatible S3 (MinIO en local, image `cgr.dev/chainguard/minio` : MinIO ne publie plus d'image communautaire depuis octobre 2025 ; le backend ne parle que l'API S3). PNG, JPEG ou SVG, 1 Mo maximum ; SVG assaini avant stockage. Dépôt par `PUT /operateurs/{id}/logo` et `PUT /reseaux/{id}/logo` ; `413 FICHIER_TROP_VOLUMINEUX`, `415 TYPE_MEDIA_NON_SUPPORTE`. | Validation-attributs | décidé (29/11/2026) |
| O8 | Contact de l'opérateur : la feuille a « Nom Contact » (prénom et nom) et « Prénom Contact » (non obligatoire). | `contactNom` et `contactPrenom` **obligatoires**. | Validation-attributs | décidé (29/11/2026) |

## Catalogue

| # | Question | Hypothèse retenue | Source | Statut |
|---|---|---|---|---|
| C1 | `garanties_generic.json` est invalide : `"actif"` sans valeur ligne 65 (garantie RV « Remplacement véhicule »), erreur signalée ligne 66. La section « Garanties Généric » de `donnees-simulation.json`, prévue comme solution de repli, a **le même défaut** (ligne 237, signalé ligne 238). | **RV inactive** (`"actif":false`), corrigé dans `garanties_generic.json` et dans `donnees-simulation.json`. Les deux fichiers se chargent ; `DonneesDeReferenceTest` vérifie la valeur. | catalogue/ | résolu (29/11/2026) |
| C2 | Les fichiers sont du JSONC (commentaires `//`). `donnees-simulation.json` enchaîne en plus **7 documents** JSON, chacun sous un titre en commentaire. | Chargeur dédié (`ChargeurJsonc`, T3) : retire les lignes `//` en gardant les numéros de ligne, et découpe `donnees-simulation.json` en sections par titre. Il refuse clés en double et contenu en trop. Les sources ne sont corrigées que sur décision du métier (C1, C5). | catalogue/ | résolu (T3) |
| C3 | Une branche n'apparaît que si au moins un produit est actif et publié. | Appliqué dans l'API de lecture du catalogue. | Spec | validé (29/11/2026) |
| C4 | « Défense et recours » figure dans le plan (T2, T9) et dans le formulaire de simulation, mais **aucune garantie générique ne porte ce nom** dans le catalogue (codes : RC, VOL, INC, BDG, ASR, PJ, A, RV, TC, TCo, PT, CB). `PJ` (Protection juridique, inactive) est-elle la même garantie ? | **« Défense et recours » = garantie générique `PJ`.** Dans `garanties_generic.json` et `donnees-simulation.json`, le libellé devient « Défense et recours » et la garantie est activée. Elle est tarifée en T9 avec la formule du classeur. Aucune compagnie ne l'accorde encore dans `garanties.json` : sa ligne vaut `NON_ACCORDEE` tant que ce n'est pas paramétré. | catalogue/garanties_generic.json, Les données de la simulation | résolu (30/11/2026) |
| C5 | Le libellé de la branche générique AUTO est « Cette garantie est obligatoire » (texte de la RC, probablement). | Libellé corrigé en **« Auto »** dans `branches_generic.json` et `donnees-simulation.json`. | catalogue/branches_generic.json | résolu (29/11/2026) |

## Tarification (Auto RC)

| # | Question | Hypothèse retenue | Source | Statut |
|---|---|---|---|---|
| T1 | La durée « pondère » le montant annuel, sans formule. | Durée de **1 à 12 mois**, prime = prime annuelle × mois / 12, arrondie par garantie (T6). Hors plage : `400 VALIDATION_ECHOUEE`. Le code `DUREE_NON_SUPPORTEE` est supprimé. | Spec, calcul de la prime | décidé (29/11/2026) |
| T2 | Garanties disponibles à la simulation. | Uniquement celles dont la formule est connue pour la compagnie et la catégorie : RC, Vol, Incendie, Bris de glace, Défense et recours (`PJ`, voir C4), Avance sur recours. Les autres sont affichées « non disponible ». | Classeur de calcul de prime | décidé (29/11/2026) |
| T3 | Catégorie de véhicule. | **Toute catégorie pour laquelle un barème existe.** Sans barème : `422 CATEGORIE_NON_SUPPORTEE`. | Données de la simulation | décidé (29/11/2026) |
| T4 | Les barèmes RC ne couvrent que 1 à 50 CV. | Au-delà de 50 CV : **tarif 50 CV**. En dessous de 1 CV : `400 VALIDATION_ECHOUEE`. Le code `PUISSANCE_HORS_BAREME` est supprimé. | tarif_auto_rc_*.json | décidé (29/11/2026) |
| T5 | Taxes, accessoires et frais : aucune ligne dans la décomposition de prime. | Taxes et frais **paramétrables par compagnie**, sans valeur par défaut. Chaque frais est **soit un taux en %, soit un montant fixe en FCFA** ; un taux précise **sa base** : prime RC, total des garanties, ou total des garanties + frais précédents. L'offre détaille `frais`, `totalFrais` et `totalPrime` = `totalPrimeGaranties` + `totalFrais`. Les valeurs seront fournies plus tard. | Décomposition de la prime | décidé (29/11/2026) |
| T6 | Arrondi. | Entiers en FCFA (`BigDecimal`, échelle 0), arrondi `HALF_UP` appliqué **après** chaque garantie, puis somme. | — | validé (29/11/2026) |
| T7 | Taux avec minimum (ex. Vol : 0,21 %, minimum 1 680) et feuille « proposition2 » (taux min et max différents). | Prime = `max(minimum, taux × base)` quand un minimum existe. Le sens de « taux max » (remorque ? borne ?) est à confirmer ; **non implémenté** tant que non précisé. | MethodeGenerique…xlsx | validé (29/11/2026) |
| T8 | Exemple de décomposition (RC 65 513, Vol 31 421, Incendie 55 361…) sans les paramètres du véhicule. | Non utilisé comme test tant que le véhicule, la compagnie et la valeur ne sont pas fournis. Les tests utilisent les barèmes JSON. | Décomposition de la prime | validé (29/11/2026) |
| T9 | Date de début de garantie. | Au minimum **aujourd'hui** (J), calculé dans le fuseau `Africa/Dakar`. Avant : `422 DATE_DEBUT_INVALIDE`. | Spec | décidé (29/11/2026) |
| T10 | Une compagnie peut ne pas accorder une garantie. | Règle `granted = false` par couple (compagnie, garantie), sans montant. | Décomposition de la prime | résolu |

## Simulation

| # | Question | Hypothèse retenue | Source | Statut |
|---|---|---|---|---|
| S1 | Simulation sans compte. | Autorisée, **non enregistrée**, limitée en débit (10 requêtes par minute et par IP). | Spec | validé (29/11/2026) |
| S2 | Simulation d'un client blacklisté par une compagnie. | Hors lot : pas de gestion des clients ni de blacklist. | Spec | reporté |
| S3 | Conservation des simulations enregistrées (15 jours). | Hors lot : pas d'enregistrement dans ce lot. | Spec | reporté |
| S4 | Le formulaire demande le « nombre de remorques attelées », les barèmes RC n'ont que remorque O/N. | Champ booléen `remorque` dans le contrat. Le nombre exact n'est pas demandé tant que son effet sur la prime n'est pas connu. | Les données de la simulation, tarif_auto_rc_*.json | validé (29/11/2026) |
| S5 | La RC est obligatoire (`(*)` dans le formulaire). Que faire si elle n'est pas demandée ? | Refus `422 GARANTIE_RC_OBLIGATOIRE` plutôt qu'un ajout silencieux ; le mobile la coche et la verrouille. | Les données de la simulation | validé (29/11/2026) |
| S6 | Champs marqués obligatoires pour la simulation mais sans effet sur les règles connues (date de 1re mise en circulation, genre, marque, carrosserie, cylindrée, poids, usage, visite technique). | **Demandés, facultatifs**, sans effet sur la prime : date de 1re mise en circulation, genre, marque, carrosserie, cylindrée, poids, usage, fin de validité de la visite technique. Valeur neuve et valeur déclarée restent obligatoires. | Les données de la simulation | décidé (29/11/2026) |
| S7 | Une compagnie sans barème pour une garantie demandée. | L'offre est renvoyée avec la ligne `NON_DISPONIBLE`, `complete = false`, et un total limité aux lignes accordées. | — | validé (29/11/2026) |

## Hors périmètre de ce lot (rappel)

Paiement, compte crédit, contrats, documents et GED, notifications réelles, force de vente, services et prestataires, marketing, reporting, import et export, données personnelles (pièces d'identité), hors-ligne mobile.
