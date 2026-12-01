# Plan du lot « Back office complet »

Statut : **proposition du 01/12/2026 ; questions du §6 tranchées le 01/12/2026.** Regroupe le lot 1 bis (catalogue administrable, C11 1er temps) et les tâches back office du lot 2 (L2-T8, L2-T11, L2-T18). Réalisé par tranches complètes (contrat OpenAPI, backend, écran, tests), comme le lot 2. Écrans : canevas back office, à compléter pour les écrans absents.

## 1. Objectif
Un gestionnaire administre tout depuis le back office, sans toucher aux fichiers de démonstration : catalogue et tarifs des compagnies (avec contrôle avant publication et historique), paramètres de la souscription, suivi des contrats et paiements, clients, utilisateurs, promotions de l'accueil et tableau de bord.

## 2. Existant (au 01/12/2026)
- **Back office** : connexion, opérateurs (fiche, logo), réseaux. Les autres entrées du menu sont « bientôt ».
- **Base** : tables du catalogue (`compagnie`, `branche`, `sous_branche`, `garantie`, `produit_branche`, `produit_sous_branche`, `compagnie_garantie`), `pricing.tarif_rc`, `frais_compagnie`, `frais_operation`, devis, pièces, paiements, contrats, objets ; journal d'audit (V2).
- **API** : lecture seule du catalogue (`/branches`, `/compagnies`), `GET /contrats`, frais d'opération par opérateur. Aucune écriture du catalogue ni des tarifs.
- **Droits** : profils `ADMIN`, `ADMIN_OPERATEUR`, `GESTIONNAIRE_OPERATEUR` (rôles `MANAGER_CATALOGUES`, `PILOTER_CONTRATS`, `COMMUNICATION`…), dans `docs/rbac`.

## 3. Périmètre

### 3.1 Catalogue
| Écran | Contenu | Règles |
|---|---|---|
| Compagnies | Liste, fiche (raison sociale, sigle, logo, téléphone, e-mail, opérateur de rattachement), activer / désactiver | Une compagnie désactivée disparaît des simulations ; ses contrats actifs restent valides |
| Branches, sous-branches, garanties | Catalogue générique : libellé, code, ordre, garantie obligatoire ou facultative, actif | Codes non modifiables une fois utilisés ; suppression interdite, seulement désactivation |
| Produits | Offre d'une compagnie sur une branche (et ses sous-branches) : nom commercial, durées proposées, actif | Un produit sans barème RC publié ne peut pas être activé |
| Garanties accordées | Pour chaque produit : garanties proposées, obligatoires ou en option, franchise | La RC est obligatoire en Auto |

### 3.2 Tarifs
- **Barèmes RC** par compagnie et par catégorie (plages de puissance, énergie, prime) : saisie en tableau et **import Excel** au **modèle Walloo24** (téléchargeable depuis l'écran, sur la base de `Table_Tarif_RC_AUTO_Cat1`), avec rapport des lignes refusées.
- **Autres garanties** : taux (sur valeur à neuf ou vénale) et minimums, par produit.
- **Taxes et frais** : coût de police par tranche, taux de taxe, FGA.
- **Versions** : toute modification crée un **brouillon** ; cycle `BROUILLON` → `CONTROLE` → `PUBLIE` → `ARCHIVE`, avec date d'effet.
- **Simulation de contrôle** avant publication :
  - contrôles bloquants (C11) : plages de puissance continues et sans chevauchement, montants positifs, toutes les catégories couvertes ;
  - primes d'un jeu de véhicules tests, **comparées à la version publiée** (écart en FCFA et en %) ; un écart de plus de **10 %** demande une confirmation.
- **Publication** par la personne qui a saisi, après la simulation de contrôle (pas de seconde validation) ; journalisée.
- **Historique** : liste des versions, auteur, date, différences ; retour à une version antérieure = nouvelle version.
- Les devis déjà émis gardent leur prix (ils sont figés) ; les nouveaux devis prennent la version publiée.

### 3.3 Souscription
- Frais d'opération : défaut de la plateforme (5 %, P27), surcharge par opérateur et par réseau.
- Moyens de paiement autorisés par nœud d'organisation (Wave, Orange Money, Free Money, Mastercard).
- Pièces exigées par produit (type, recto / verso, obligatoire).
- Durée de validité d'un devis (30 min) et de conservation des devis enregistrés (15 jours, P18), aujourd'hui en configuration.

### 3.4 Contrats et paiements
- Liste filtrée (période, statut, compagnie, immatriculation, téléphone) avec export CSV.
- Fiche : assuré, véhicule, garanties, montants, attestation (téléchargement, renvoi par SMS), pièces déposées (consultation réservée aux profils `ADMIN` et `ADMIN_OPERATEUR`, journalisée), paiements et notifications reçues du prestataire.
- **Annulation et remboursement** (L2-T8) : motif obligatoire, contrat `ANNULE`, paiement `REMBOURSE`, attestation invalidée sur la page du QR. Tant que les vrais prestataires ne sont pas branchés (L2-T9), le remboursement est **manuel** : le gestionnaire rembourse hors application puis le déclare (référence, date, montant).

### 3.5 Clients
Liste (nom, téléphone, date d'inscription, nombre de contrats), fiche (identité, objets, devis, contrats), **blocage** : connexion refusée, sessions révoquées, motif journalisé ; déblocage.

### 3.6 Utilisateurs du back office
Création d'un gestionnaire (nom, e-mail, téléphone, organisation de rattachement, profil), invitation par e-mail, désactivation, réinitialisation du mot de passe. Profils et droits : consultation des profils existants et **attribution seulement** (pas de profil sur mesure).

### 3.7 Contenus de l'application
Promotions de l'accueil (L2-T18) : titre, image, compagnie ou produit visé, dates de début et de fin, ordre. Une promotion expirée disparaît de l'accueil.

### 3.8 Tableau de bord
Ventes (nombre et montant) du jour, de la semaine et du mois, contrats actifs, paiements du jour par statut et par moyen, répartition par compagnie. Périmètre limité à l'organisation de l'utilisateur.

## 4. Socle transverse
- Chaque écran contrôlé par les permissions existantes (`MANAGER_CATALOGUES`, `PILOTER_CONTRATS`, `COMMUNICATION`, `ANALYSE_REPORTING`…) et limité au périmètre de l'utilisateur (plateforme, opérateur).
- Toute écriture inscrite au journal d'audit (qui, quand, avant / après).
- Composants communs : tableau paginé avec filtres, formulaire, import de fichier, confirmation.

## 5. Ordre des tâches
| # | Tâche | Critère de sortie |
|---|---|---|
| BO-T1 | Contrat OpenAPI du lot, codes d'erreur, droits par écran | Lint Redocly vert ; un profil sans droit reçoit 403 |
| BO-T2 | Compagnies, catalogue générique, produits, garanties accordées | Une compagnie désactivée n'apparaît plus dans une simulation |
| BO-T3 | Versions des tarifs, barèmes RC (saisie et import Excel) | Le fichier de démonstration AXA importé redonne les primes actuelles |
| BO-T4 | Autres garanties, taxes et frais | Prime de l'exemple Figma retrouvée à partir des écrans (79 078 FCFA) |
| BO-T5 | Simulation de contrôle et publication, historique | Une plage de puissance trouée bloque la publication ; un devis déjà émis garde son prix |
| BO-T6 | Paramètres de souscription : frais, moyens, pièces, durées | Un moyen retiré n'est plus proposé dans l'application |
| BO-T7 | Contrats et paiements : liste, fiche, pièces, notifications | Parcours mobile payé visible en back office avec son attestation |
| BO-T8 | Annulation et remboursement (L2-T8) | Contrat `ANNULE`, paiement `REMBOURSE`, QR « non valide » |
| BO-T9 | Clients et blocage | Un client bloqué ne peut plus se connecter, même avec une session ouverte |
| BO-T10 | Utilisateurs du back office et profils | Un gestionnaire créé se connecte et ne voit que son périmètre |
| BO-T11 | Promotions de l'accueil (L2-T18) | Une promotion expirée disparaît de l'accueil |
| BO-T12 | Tableau de bord | Chiffres égaux à la somme des contrats et paiements de la période |

BO-T2 à BO-T5 remplacent les fichiers JSON de démonstration comme source des offres : à faire d'un bloc.

## 6. Décisions (01/12/2026)
| # | Question | Décision |
|---|---|---|
| BO-D1 | Format de l'import Excel | Modèle Walloo24 imposé |
| BO-D2 | Seuil d'écart de la simulation de contrôle | 10 % : au-delà, confirmation demandée |
| BO-D3 | Qui publie une version de tarifs | La personne qui a saisi, après contrôle |
| BO-D4 | Profils sur mesure | Non : attribution des profils existants seulement |
| BO-D5 | Profil « Gestionnaire compagnie » (C11, 2e temps) | Lot suivant |
| BO-D6 | Remboursement sans vrais prestataires | Manuel, déclaré dans le back office |
| BO-D7 | Consultation des pièces déposées | `ADMIN` et `ADMIN_OPERATEUR` seulement, journalisée |

## 7. Hors périmètre
Profil « Gestionnaire compagnie » (lot suivant, BO-D5), commissions et comptes de crédit des réseaux (lot 3), codes promo (L2-T14), sinistres, facturation des compagnies, rapprochement comptable, notifications push et SMS de masse.
