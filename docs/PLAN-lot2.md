# Plan du lot 2 : souscription, paiement et commission du réseau

Statut : **proposé le 30/11/2026**, à valider. Décisions métier : voir `questions-ouvertes.md`, section « Souscription et paiement » (P1 à P9). Maquettes : canevas « Walloo24 — Nouveau back office », rangée « Lot 2 ».

## 1. Objectif
Depuis le résultat d'une simulation, un client (ou un vendeur pour son client) choisit une offre, la paie par Wave, Orange Money, carte bancaire ou compte de crédit vendeur, et reçoit aussitôt un contrat actif et son attestation. Le réseau qui a vendu reçoit sa commission sur son compte de crédit. Le back office suit les contrats et les commissions.

## 2. Prérequis
- Lot 1 terminé : T11 (back office) et T12 (mobile) livrés.
- **Lot 1 bis, catalogue administrable** (décision C11, 1er temps) : API de lecture et d'écriture des produits, sous-branches, garanties accordées, barèmes RC, règles de calcul et frais. L'opérateur saisit pour la compagnie. Sans cela, les offres restent figées dans les fichiers de démonstration.
- Comptes marchands chez les prestataires de paiement (Wave, Orange Money, agrégateur carte) : **dépendance externe**, à lancer dès maintenant (délai d'ouverture inconnu). En attendant, un simulateur de prestataire permet de tout développer et tester.

## 3. Parcours
1. **Résultat de simulation** → le client choisit une offre complète.
2. **Récapitulatif** : véhicule (immatriculation), assuré, période, détail de la prime TTC, frais de service, total à payer. Le serveur recalcule l'offre et la **fige dans un devis** valable 30 minutes.
3. **Paiement** : choix du moyen, parmi ceux autorisés pour l'organisation (spec RGP1-0022). Le serveur vérifie l'unicité du véhicule (P5), puis lance le paiement.
4. **Confirmation** du prestataire (notification signée) → contrat **actif**, attestation PDF, SMS, commission créditée au réseau.
5. **Échec ou expiration** → le devis reste utilisable jusqu'à sa fin de validité, le client peut réessayer.

## 4. Modèle de données (nouveaux modules Modulith)
- **souscription** : `devis` (offre figée : compagnie, produit, garanties, montants, frais de service, validité), `contrat` (numéro `W24-AUTO-AAAA-NNNNNN`, statut, assuré, réseau et vendeur), `operation` (souscription ; plus tard renouvellement, avenant), `objet_assure` (véhicule : immatriculation et caractéristiques), `attestation` (clé de stockage du PDF).
- **paiement** : `paiement` (montant, moyen, statut, clé d'idempotence), `transaction_prestataire` (référence, notification brute, signature vérifiée), `moyen_autorise` (par nœud d'organisation).
- **credit** : `compte_credit` (vendeur ou réseau), `mouvement` (débit, crédit, commission, reprise, dépôt, retrait), en écriture seule ; le solde est la somme des mouvements.
- **pricing** (existant) : `frais_service` (taux par opérateur, hérité par les nœuds du réseau, surcharge possible par nœud).

Tous les montants sont des entiers en FCFA, arrondis `HALF_UP` (règle T6 du lot 1).

## 5. États
- **Paiement** : `INITIE` → `EN_ATTENTE_CONFIRMATION` → `CONFIRME` | `ECHOUE` | `EXPIRE` ; `CONFIRME` → `REMBOURSE`.
- **Contrat** : `EN_ATTENTE_PAIEMENT` → `ACTIF` → `EXPIRE` (date de fin passée) | `ANNULE`. Un contrat n'existe en base qu'à partir du premier paiement initié.

## 6. API (OpenAPI d'abord)
| Méthode | Chemin | Rôle |
|---|---|---|
| POST | `/souscriptions/devis` | Recalcule l'offre choisie et la fige ; renvoie le récapitulatif |
| POST | `/souscriptions/devis/{id}/paiements` | Lance le paiement (moyen, téléphone) ; en-tête `Idempotency-Key` |
| POST | `/paiements/notifications/{prestataire}` | Notification signée du prestataire ; idempotente |
| GET | `/paiements/{id}` | Statut, pour l'attente côté mobile |
| GET | `/contrats`, `/contrats/{id}` | Liste filtrée (période, statut, compagnie, réseau) et détail |
| GET | `/contrats/{id}/attestation` | PDF |
| POST | `/contrats/{id}/annulation` | Annulation, reprise de commission, remboursement |
| GET | `/commissions?periode=AAAA-MM` | Synthèse par réseau |
| GET | `/comptes-credit/{id}/mouvements` | Relevé |
| GET/PUT | `/operateurs/{id}/frais-service` | Taux de frais de service |

Nouveaux codes d'erreur (à ajouter à `CodeErreur` et `codes-erreur.md`) : `DEVIS_EXPIRE`, `VEHICULE_DEJA_ASSURE`, `MOYEN_PAIEMENT_NON_AUTORISE`, `SOLDE_INSUFFISANT`, `PAIEMENT_DEJA_CONFIRME`, `OFFRE_INCOMPLETE`.

## 7. Ordre des tâches
| # | Tâche | Critère de sortie |
|---|---|---|
| L2-T1 | Contrat OpenAPI du lot 2, codes d'erreur | Lint Redocly vert ; codes synchronisés (`CodeErreurContratTest`) |
| L2-T2 | Frais de service : taux par opérateur, héritage par nœud, calcul | Tests : 3 % de 115 815 = 3 474 ; surcharge d'un nœud prise en compte |
| L2-T3 | Devis figé et unicité du véhicule | Un devis expiré est refusé ; un véhicule déjà couvert sur la période répond `VEHICULE_DEJA_ASSURE` |
| L2-T4 | Module paiement : interface `PrestatairePaiement`, simulateur, notifications signées, idempotence, expiration | Une notification rejouée ne crée ni second contrat ni seconde commission |
| L2-T5 | Compte de crédit : mouvements, solde, paiement par crédit vendeur | Paiement refusé si solde insuffisant ; solde = somme des mouvements |
| L2-T6 | Activation du contrat, attestation PDF (stockage S3 existant), SMS | Contrat actif et attestation téléchargeable dès la confirmation |
| L2-T7 | Commission du réseau : crédit à la confirmation, reprise à l'annulation, synthèse mensuelle | Totaux du relevé = somme des contrats de la période |
| L2-T8 | Annulation et remboursement | Commission reprise, paiement `REMBOURSE`, contrat `ANNULE` |
| L2-T9 | Adaptateurs Wave, Orange Money, carte (derrière un drapeau, par prestataire) | Paiement réel de bout en bout dans l'environnement de test de chaque prestataire |
| L2-T10 | Mobile : récapitulatif, paiement, attente, confirmation | Parcours de bout en bout avec le simulateur |
| L2-T11 | Back office : contrats, commissions, paramétrage des frais et des moyens autorisés | Parcours de bout en bout |

L2-T9 dépend des comptes marchands (§2) ; toutes les autres tâches avancent avec le simulateur.

## 8. Tests
- Unitaires : frais de service, commission, arrondis, transitions d'état.
- Intégration (Testcontainers) : parcours complet devis → paiement → notification → contrat actif → commission ; rejeu de notification ; double clic sur « Payer » ; notification arrivée après l'expiration.
- Contrat : chaque réponse conforme à `openapi.yaml`.

## 9. Risques
- **Réglementation** : le compte de crédit vendeur détient de l'argent pour le compte de tiers ; son statut juridique (monnaie électronique ou non) est à vérifier avec un juriste avant la mise en production.
- **Attestation** : son format officiel et ses mentions obligatoires sont à obtenir des compagnies.
- **Validation automatique** (P4) : une offre mal paramétrée produit des contrats réels ; d'où les contrôles automatiques avant publication (C11) et l'annulation possible.
- **Prestataires** : délais d'ouverture des comptes et différences d'API ; d'où l'interface unique et le simulateur.

## 10. Hors périmètre du lot 2
Renouvellement, avenants et résiliation à l'initiative du client, sinistres, contrats multi-véhicules, codes promo (P9), dépôt et retrait sur le compte de crédit par Mobile Money, rapprochement comptable automatique avec les relevés des prestataires, facturation des compagnies.
