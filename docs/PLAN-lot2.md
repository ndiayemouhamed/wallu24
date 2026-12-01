# Plan du lot 2 : souscription, paiement et commission du réseau

Statut : **validé le 30/11/2026** (lot 2 avant le lot 1 bis : le catalogue reste celui de démonstration). Réalisé par tranches complètes (contrat, backend, tests), dans l'ordre du §7. Décisions métier : voir `questions-ouvertes.md`, section « Souscription et paiement » (P1 à P25). Écrans de référence : **mobile = Figma « Walloo24_Web-Mobile_app (Copy) », version V1** (simulation, offre, inscription, panier, pièces, paiement) ; **back office** = canevas « Walloo24 — Nouveau back office », rangée « Lot 2 ».

## 1. Objectif
Depuis le résultat d'une simulation, un client (ou un vendeur pour son client) choisit une offre, la paie par Wave, Orange Money, Free Money ou Mastercard, et reçoit aussitôt un contrat actif et son attestation. Le réseau qui a vendu reçoit sa commission sur son compte de crédit. Le back office suit les contrats et les commissions.

## 2. Prérequis
- Lot 1 terminé : T11 (back office) et T12 (mobile) livrés.
- **Lot 1 bis, catalogue administrable** (décision C11, 1er temps) : API de lecture et d'écriture des produits, sous-branches, garanties accordées, barèmes RC, règles de calcul et frais. L'opérateur saisit pour la compagnie. Sans cela, les offres restent figées dans les fichiers de démonstration.
- Comptes marchands chez les prestataires de paiement (Wave, Orange Money, Free Money, agrégateur Mastercard) : **dépendance externe**, à lancer dès maintenant (délai d'ouverture inconnu). En attendant, un simulateur de prestataire permet de tout développer et tester.

## 3. Parcours
1. **Résultat de simulation** → le client choisit une offre complète.
2. **Offre d'assurance** (écran Figma) : branche, catégorie, véhicule, période, garanties, prime nette, coût de police, taxes, FGA, prime TTC, frais d'opération, total à payer. Le serveur recalcule l'offre et la **fige dans un devis** valable 30 minutes. Deux actions : **Enregistrer** (le devis reste consultable jusqu'à sa fin de validité) ou **Payer**.
3. **Compte** : un visiteur s'inscrit à ce moment (particulier ou professionnel, code reçu par SMS, code secret), puis retrouve son devis.
4. **Panier** : un ou plusieurs devis (plusieurs branches à terme) payés en une fois.
5. **Pièces justificatives** : carte grise et pièce d'identité, recto et verso, déposées avant le paiement (stockage S3 existant, taille et format contrôlés).
6. **Paiement** : choix du moyen, parmi ceux autorisés pour l'organisation (spec RGP1-0022). Le serveur vérifie l'unicité du véhicule (P5), puis lance le paiement.
7. **Confirmation** du prestataire (notification signée) → contrat **actif**, attestation PDF, SMS, commission créditée au réseau.
8. **Échec ou expiration** → le devis reste utilisable jusqu'à sa fin de validité, le client peut réessayer.

## 4. Modèle de données (nouveaux modules Modulith)
- **souscription** : `devis` (offre figée : compagnie, produit, garanties, montants, frais d'opération, validité), `contrat` (numéro `W24-AUTO-AAAA-NNNNNN`, statut, assuré, réseau et vendeur), `operation` (souscription ; plus tard renouvellement, avenant), `objet_assure` (véhicule : immatriculation et caractéristiques), `attestation` (clé de stockage du PDF), `panier` et `ligne_panier`, `piece_justificative` (type, recto ou verso, clé de stockage).
- **paiement** : `paiement` (montant, moyen, statut, clé d'idempotence), `transaction_prestataire` (référence, notification brute, signature vérifiée), `moyen_autorise` (par nœud d'organisation).
- **credit** : `compte_credit` du réseau, `mouvement` (commission, reprise), en écriture seule ; le solde est la somme des mouvements. Pas de paiement par compte de crédit vendeur dans ce lot (P3).
- **pricing** (existant) : `frais_operation` (taux sur la prime nette, par opérateur, hérité par les nœuds du réseau, surcharge possible par nœud).

Tous les montants sont des entiers en FCFA, arrondis `HALF_UP` (règle T6 du lot 1).

## 5. États
- **Paiement** : `INITIE` → `EN_ATTENTE_CONFIRMATION` → `CONFIRME` | `ECHOUE` | `EXPIRE` ; `CONFIRME` → `REMBOURSE`.
- **Contrat** : `EN_ATTENTE_PAIEMENT` → `ACTIF` → `EXPIRE` (date de fin passée) | `ANNULE`. Un contrat n'existe en base qu'à partir du premier paiement initié.

## 6. API (OpenAPI d'abord)
| Méthode | Chemin | Rôle |
|---|---|---|
| POST | `/souscriptions/devis` | Recalcule l'offre choisie et la fige ; renvoie le récapitulatif |
| GET | `/souscriptions/devis` | Devis enregistrés de l'utilisateur |
| POST | `/paniers/courant/lignes` | Ajoute un devis au panier |
| PUT | `/souscriptions/devis/{id}/pieces/{type}` | Dépose une pièce (carte grise, pièce d'identité, recto ou verso) |
| POST | `/paniers/courant/paiements` | Lance le paiement du panier (moyen, téléphone) ; en-tête `Idempotency-Key` |
| POST | `/paiements/notifications/{prestataire}` | Notification signée du prestataire ; idempotente |
| GET | `/paiements/{id}` | Statut, pour l'attente côté mobile |
| GET | `/contrats`, `/contrats/{id}` | Liste filtrée (période, statut, compagnie, réseau) et détail |
| GET | `/contrats/{id}/attestation` | PDF |
| POST | `/contrats/{id}/annulation` | Annulation, reprise de commission, remboursement |
| GET | `/commissions?periode=AAAA-MM` | Synthèse par réseau |
| GET | `/comptes-credit/{id}/mouvements` | Relevé |
| GET | `/attestations/{code}` | Page publique du QR code : valide ou non, immatriculation, assureur, dates (P15) |
| GET/PUT | `/produits/{id}/pieces-requises` | Pièces exigées par produit (P12) |
| PUT | `/paniers/courant/code-vendeur` | Rattache la vente au réseau d'un vendeur (P22) |
| GET | `/promotions` | Bulles de l'accueil : promotions en cours des assureurs (P25) |
| PUT | `/paniers/courant/code-promo` | Applique un code promo (un seul par contrat, P9) |
| GET/POST | `/produits/{id}/codes-promo` | Codes promo d'un produit, créés par l'assureur (P9) |
| GET/PUT | `/operateurs/{id}/frais-operation` | Taux de frais d'opération |

Nouveaux codes d'erreur (à ajouter à `CodeErreur` et `codes-erreur.md`) : `DEVIS_EXPIRE`, `VEHICULE_DEJA_ASSURE`, `MOYEN_PAIEMENT_NON_AUTORISE`, `PIECE_MANQUANTE`, `FICHIER_NON_ACCEPTE`, `CODE_PROMO_INVALIDE`, `PAIEMENT_DEJA_CONFIRME`, `OFFRE_INCOMPLETE`.

## 7. Ordre des tâches

**Jalon A (30/11/2026) : parcours client de bout en bout avec les simulateurs.** Ordre retenu :
L2-T0 (inscription, livrée : PR #25 et #26), L2-T1 (contrat du reste du parcours), L2-T2,
L2-T3, L2-T5 (pièces, sans panier multi-devis : P30), L2-T4 (simulateur), L2-T6, puis L2-T10 (mobile).
Ensuite : L2-T16 (Mes simulations), L2-T19 (Mes objets), puis L2-T11 (back office).
L2-T7 et L2-T17 passent au lot 3 : pas de code vendeur ni de commission réseau dans ce lot (P26). Le reste (back office, annulation, codes
promo, tiers payeur, QR code, promotions, vrais prestataires) suit au jalon B.

| # | Tâche | Critère de sortie |
|---|---|---|
| L2-T0 | Inscription des clients : identité, code SMS, code secret, compte `CLIENT` (I1 à I4) | Parcours complet en test d'intégration ; 5 codes faux terminent l'inscription ; un code secret trop simple est refusé |
| L2-T1 | Contrat OpenAPI du lot 2, codes d'erreur | Lint Redocly vert ; codes synchronisés (`CodeErreurContratTest`) |
| L2-T2 | Frais d'opération : taux sur la prime nette par opérateur (défaut plateforme 5 %, P27), calcul ; la surcharge par réseau viendra avec le paramétrage du back office (L2-T11) | Tests : 5 % de 79 078 = 3 954 (exemple du Figma, arrondi HALF_UP) ; surcharge d'un nœud prise en compte |
| L2-T3 | Devis figé et unicité du véhicule | Un devis expiré est refusé ; un véhicule déjà couvert sur la période répond `VEHICULE_DEJA_ASSURE` |
| L2-T4 | Module paiement : interface `PrestatairePaiement`, simulateur, notifications signées, idempotence, expiration | Une notification rejouée ne crée ni second contrat ni seconde commission |
| L2-T5 | Devis enregistrés, panier, pièces justificatives | Un panier sans pièce répond `PIECE_MANQUANTE` ; un fichier trop lourd ou d'un autre format est refusé |
| L2-T6 | Activation du contrat, attestation PDF (stockage S3 existant), SMS | Contrat actif et attestation téléchargeable dès la confirmation |
| L2-T7 | **Lot 3 (P26).** Compte de crédit du réseau et commission : crédit à la confirmation, reprise à l'annulation, synthèse mensuelle | Totaux du relevé = somme des contrats de la période |
| L2-T8 | Annulation et remboursement | Commission reprise, paiement `REMBOURSE`, contrat `ANNULE` |
| L2-T9 | Adaptateurs Wave, Orange Money, Free Money, Mastercard (derrière un drapeau, par prestataire) | Paiement réel de bout en bout dans l'environnement de test de chaque prestataire |
| L2-T10 | Mobile, d'après le Figma V1 : offre, inscription dans le parcours, panier, pièces, paiement, confirmation | Parcours de bout en bout avec le simulateur |
| L2-T11 | Back office : contrats, commissions, paramétrage des frais, des moyens autorisés et des pièces exigées par produit | Parcours de bout en bout |
| L2-T12 | Attestation vérifiable : QR code et page publique (P15) | La page n'affiche aucune donnée personnelle ; un code inconnu répond « attestation introuvable » |
| L2-T13 | Conservation des pièces : suppression automatique à la fin du contrat + 5 ans (P13) | Tâche planifiée testée avec une horloge injectée |
| L2-T14 | Codes promo : création par l'assureur, application au panier, déduction du montant reversé à l'assureur (P9) | Un code expiré ou épuisé est refusé ; un seul code par contrat ; taxes et commission inchangées |
| L2-T15 | Tiers payeur : lien de paiement envoyé par SMS à un proche (P17) | Le lien expire avec le devis ; le contrat reste au nom du client |
| L2-T19 | Mes objets (ajouté le 30/11/2026) : véhicules du client, ajoutés à la souscription ou à la main, « Assurer ce véhicule » qui préremplit la simulation, état de l'assurance et attestation | Un véhicule payé apparaît sans saisie ; un véhicule ajouté à la main préremplit la simulation |
| L2-T16 | Mes simulations : devis enregistrés 15 jours, prix recalculé après 30 minutes (P18) | Un devis de 16 jours n'apparaît plus ; un devis ancien affiche le nouveau prix avant paiement |
| L2-T17 | **Lot 3 (P26).** Code vendeur : saisie ou QR avant paiement, rattachement au réseau, commission (P22) | Sans code, aucune commission ; un code inconnu est refusé |
| L2-T18 | Promotions de l'accueil gérées dans le back office (P25) | Une promotion expirée disparaît de l'accueil |

L2-T9 dépend des comptes marchands (§2) ; toutes les autres tâches avancent avec le simulateur.

## 8. Tests
- Unitaires : frais d'opération, commission, arrondis, transitions d'état.
- Intégration (Testcontainers) : parcours complet devis → paiement → notification → contrat actif → commission ; rejeu de notification ; double clic sur « Payer » ; notification arrivée après l'expiration.
- Contrat : chaque réponse conforme à `openapi.yaml`.

## 9. Risques
- **Réglementation** : le compte de crédit du réseau détient de l'argent dû à des tiers ; son statut juridique est à vérifier avec un juriste avant la mise en production. Les pièces d'identité sont des données personnelles : durée de conservation et accès à définir.
- **Attestation** : son format officiel et ses mentions obligatoires sont à obtenir des compagnies.
- **Validation automatique** (P4) : une offre mal paramétrée produit des contrats réels ; d'où les contrôles automatiques avant publication (C11) et l'annulation possible.
- **Prestataires** : délais d'ouverture des comptes et différences d'API ; d'où l'interface unique et le simulateur.

## 10. Hors périmètre du lot 2
Lot 3 : mode vendeur (P21), déclaration et suivi des sinistres (P20).
Renouvellement, avenants et résiliation à l'initiative du client, sinistres, contrats multi-véhicules, lecture à voix haute (P14), connexion Google / Apple / LinkedIn (P16), annulation par le client dans l'application (P8), paiement par compte de crédit vendeur, dépôt et retrait sur un compte de crédit, rapprochement comptable automatique avec les relevés des prestataires, facturation des compagnies.
