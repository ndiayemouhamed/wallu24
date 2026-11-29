# Questions ouvertes et hypothèses retenues

Règle : quand une règle est ambiguë ou « à définir » dans la spec, on retient l'**hypothèse la plus prudente** (celle qui n'invente rien, ne rend rien disponible par erreur et reste facile à changer), on la note ici, et on avance. Chaque ligne est à confirmer par le métier. Statut : `à confirmer` tant qu'il n'y a pas de réponse.

## Authentification et comptes

| # | Question | Hypothèse retenue | Source | Statut |
|---|---|---|---|---|
| A1 | La spec fait du couple téléphone + mot de passe la clé d'unicité, avec un mot de passe de 4 caractères. | **Unicité sur le téléphone seul.** Le secret est un PIN de 6 chiffres minimum, stocké haché (Argon2id), jamais comparé entre utilisateurs. | Spec, RGP1-0003 | à confirmer |
| A2 | Verrouillage après erreurs ? | 3 échecs consécutifs : blocage 15 minutes, message neutre (sans dire si l'identifiant existe). Contrat (T2) : un compte bloqué ou inactif répond aussi `401 IDENTIFIANTS_INVALIDES`, avec un texte qui mentionne la possibilité d'un blocage temporaire. | Spec, page de connexion | à confirmer |
| A3 | Le code SMS de validation (inscription) existe-t-il dans ce lot ? | **Non.** Interface `SmsGateway` avec une implémentation de test qui journalise le code. Pas d'envoi réel. | Spec, RGP1-0005 | à confirmer |
| A4 | Identifiants du back office : login et mot de passe (maquette) ou téléphone + PIN ? | Back office : login + mot de passe (12 caractères minimum). Mobile : téléphone + PIN. Deux types d'identifiants sur le même compte. | Maquettes BO / spec | à confirmer |
| A5 | Durée de vie des jetons ? | Access token 15 minutes, refresh token 7 jours avec rotation et révocation. | Doc d'architecture (15 à 30 min) | à confirmer |

## Rôles et droits

| # | Question | Hypothèse retenue | Source | Statut |
|---|---|---|---|---|
| R1 | La spec prévoit des rôles créables par l'opérateur ; les JSON les marquent tous `locked: true`. | Les 42 rôles et 9 profils sont **chargés en lecture seule** depuis `docs/rbac/`. Pas d'écran de création de rôle dans ce lot. | rbac/roles.json | à confirmer |
| R2 | Le profil `CLIENT` référence `ANALYSE_ClIENT`, qui n'existe pas (le rôle réel est `ANALYSE_CLIENT`, utilisé par aucun profil). | Le chargeur **rejette** les références inconnues et le test d'intégrité des données échoue. On corrige dans le seed (`ANALYSE_CLIENT`) et on le signale ici. | rbac/profiles.json | à confirmer |
| R3 | Rôles quasi doublons (`PILOTER_CONTRAT` / `PILOTER_CONTRATS`, `OP_CONTRAT` / `PILOTER_OP_CONTRATS`). | Conservés tels quels, sans fusion. | rbac/roles.json | à confirmer |
| R4 | Cloisonnement entre opérateurs. | Toute donnée métier porte un `operateur_id`. Tout accès est filtré par l'opérateur de l'utilisateur connecté, sauf profil `ADMIN_PLATEFORME`. | Spec (1 à N opérateurs) | à confirmer |

## Organisation et identifiants

| # | Question | Hypothèse retenue | Source | Statut |
|---|---|---|---|---|
| O1 | Format de l'identifiant opérateur (`SN-WALLOO-0001`) vs. numéros 1, 2, 3 dans les maquettes. | Code généré `codePays-NOM-4chiffres`, unique, non modifiable. L'`id` technique reste un UUID. | Validation-attributs | à confirmer |
| O2 | Ninéa et registre du commerce sur chaque réseau alors que l'opérateur les porte déjà (question posée dans la feuille). | Champs **facultatifs** sur le réseau, obligatoires sur l'opérateur. | Validation-attributs | à confirmer |
| O3 | Utilité et plage du « taux de rémunération sur les frais de transaction ». | Champ stocké (0 à 100 %, 2 décimales), **sans aucun calcul** dans ce lot. | Spec, feuille Réseau | à confirmer |
| O4 | Nombre de gestionnaires par opérateur. | Illimité. | Validation-attributs | à confirmer |
| O5 | Site web : obligatoire ou non ? | Facultatif (la feuille dit les deux). Même règle pour le réseau, que la feuille marque obligatoire. | Validation-attributs | à confirmer |
| O6 | Format de l'« ID Réseau » (unique, obligatoire, sans format). | Saisi à la création, unique sur la plateforme, non modifiable, majuscules, chiffres et tirets (2 à 30 caractères). | Validation-attributs, feuille Réseau | à confirmer |
| O7 | Logo de l'opérateur et du réseau (obligatoire pour le réseau). | Hors lot : pas de stockage de fichiers. Champ absent du contrat. | Validation-attributs | à confirmer |
| O8 | Contact de l'opérateur : la feuille a « Nom Contact » (prénom et nom) et « Prénom Contact » (non obligatoire). | `contactNom` obligatoire, `contactPrenom` facultatif. | Validation-attributs | à confirmer |

## Catalogue

| # | Question | Hypothèse retenue | Source | Statut |
|---|---|---|---|---|
| C1 | `garanties_generic.json` est invalide : `"actif"` sans valeur ligne 65 (garantie RV « Remplacement véhicule »), erreur signalée ligne 66. La section « Garanties Généric » de `donnees-simulation.json`, prévue comme solution de repli, a **le même défaut** (ligne 237, signalé ligne 238). | Le chargeur refuse les deux (test `DonneesDeReferenceTest`). Pour le seed (T7) : copie corrigée avec RV `actif: false`, l'hypothèse qui ne rend rien disponible par erreur. À corriger dans la source. | catalogue/ | à confirmer |
| C2 | Les fichiers sont du JSONC (commentaires `//`). `donnees-simulation.json` enchaîne en plus **7 documents** JSON, chacun sous un titre en commentaire. | Chargeur dédié (`ChargeurJsonc`, T3) : retire les lignes `//` en gardant les numéros de ligne, et découpe `donnees-simulation.json` en sections par titre. Il refuse clés en double et contenu en trop. Les sources ne sont pas modifiées. | catalogue/ | résolu (T3) |
| C3 | Une branche n'apparaît que si au moins un produit est actif et publié. | Appliqué dans l'API de lecture du catalogue. | Spec | à confirmer |
| C4 | « Défense et recours » figure dans le plan (T2, T9) et dans le formulaire de simulation, mais **aucune garantie générique ne porte ce nom** dans le catalogue (codes : RC, VOL, INC, BDG, ASR, PJ, A, RV, TC, TCo, PT, CB). `PJ` (Protection juridique, inactive) est-elle la même garantie ? | Pas de garantie « Défense et recours » tant que ce n'est pas tranché ; T9 ne la tarifie pas. | catalogue/garanties_generic.json, Les données de la simulation | à confirmer |
| C5 | Le libellé de la branche générique AUTO est « Cette garantie est obligatoire » (texte de la RC, probablement). | Donnée reprise telle quelle au seed ; correction à faire dans la source. | catalogue/branches_generic.json | à confirmer |

## Tarification (Auto RC)

| # | Question | Hypothèse retenue | Source | Statut |
|---|---|---|---|---|
| T1 | La durée « pondère » le montant annuel, sans formule. | **Seule la durée de 12 mois est acceptée.** Toute autre durée renvoie une erreur `DUREE_NON_SUPPORTEE`. Pas de prorata inventé. | Spec, calcul de la prime | à confirmer |
| T2 | Garanties disponibles à la simulation. | Uniquement celles dont la formule est connue pour la compagnie et la catégorie : RC, Vol, Incendie, Bris de glace, Défense et recours, Avance sur recours. Les autres sont affichées « non disponible ». | Classeur de calcul de prime | à confirmer |
| T3 | Catégorie de véhicule. | **Catégorie 1 (véhicule particulier) uniquement.** Les catégories 2 à 5 renvoient `CATEGORIE_NON_SUPPORTEE`. | Données de la simulation | à confirmer |
| T4 | Les barèmes RC ne couvrent que 1 à 50 CV. | Au-delà de 50 CV ou en dessous de 1 CV : erreur `PUISSANCE_HORS_BAREME`, jamais d'extrapolation. | tarif_auto_rc_*.json | à confirmer |
| T5 | Taxes, accessoires et frais : aucune ligne dans la décomposition de prime. | Le total est une **somme des primes de garanties**, nommée `totalPrimeGaranties`. Pas d'étiquette « TTC ». | Décomposition de la prime | à confirmer |
| T6 | Arrondi. | Entiers en FCFA (`BigDecimal`, échelle 0), arrondi `HALF_UP` appliqué **après** chaque garantie, puis somme. | — | à confirmer |
| T7 | Taux avec minimum (ex. Vol : 0,21 %, minimum 1 680) et feuille « proposition2 » (taux min et max différents). | Prime = `max(minimum, taux × base)` quand un minimum existe. Le sens de « taux max » (remorque ? borne ?) est à confirmer ; **non implémenté** tant que non précisé. | MethodeGenerique…xlsx | à confirmer |
| T8 | Exemple de décomposition (RC 65 513, Vol 31 421, Incendie 55 361…) sans les paramètres du véhicule. | Non utilisé comme test tant que le véhicule, la compagnie et la valeur ne sont pas fournis. Les tests utilisent les barèmes JSON. | Décomposition de la prime | à confirmer |
| T9 | Date de début de garantie. | Au minimum J+1 (règle de la spec), calculée dans le fuseau `Africa/Dakar`. | Spec | à confirmer |
| T10 | Une compagnie peut ne pas accorder une garantie. | Règle `granted = false` par couple (compagnie, garantie), sans montant. | Décomposition de la prime | résolu |

## Simulation

| # | Question | Hypothèse retenue | Source | Statut |
|---|---|---|---|---|
| S1 | Simulation sans compte. | Autorisée, **non enregistrée**, limitée en débit (10 requêtes par minute et par IP). | Spec | à confirmer |
| S2 | Simulation d'un client blacklisté par une compagnie. | Hors lot : pas de gestion des clients ni de blacklist. | Spec | reporté |
| S3 | Conservation des simulations enregistrées (15 jours). | Hors lot : pas d'enregistrement dans ce lot. | Spec | reporté |
| S4 | Le formulaire demande le « nombre de remorques attelées », les barèmes RC n'ont que remorque O/N. | Champ booléen `remorque` dans le contrat. Le nombre exact n'est pas demandé tant que son effet sur la prime n'est pas connu. | Les données de la simulation, tarif_auto_rc_*.json | à confirmer |
| S5 | La RC est obligatoire (`(*)` dans le formulaire). Que faire si elle n'est pas demandée ? | Refus `422 GARANTIE_RC_OBLIGATOIRE` plutôt qu'un ajout silencieux ; le mobile la coche et la verrouille. | Les données de la simulation | à confirmer |
| S6 | Champs marqués obligatoires pour la simulation mais sans effet sur les règles connues (date de 1re mise en circulation, genre, marque, carrosserie, cylindrée, poids, usage, visite technique). | Non demandés dans ce lot : ils n'entrent dans aucun calcul connu. Valeur neuve et valeur déclarée sont demandées. | Les données de la simulation | à confirmer |
| S7 | Une compagnie sans barème pour une garantie demandée. | L'offre est renvoyée avec la ligne `NON_DISPONIBLE`, `complete = false`, et un total limité aux lignes accordées. | — | à confirmer |

## Hors périmètre de ce lot (rappel)

Paiement, compte crédit, contrats, documents et GED, notifications réelles, force de vente, services et prestataires, marketing, reporting, import et export, données personnelles (pièces d'identité), hors-ligne mobile.
