# Reprise du projet Walloo24 (état au 01/12/2026, après merge de #37)

À donner en début de conversation pour reprendre sans relire l'historique.

## Règles de travail
- Je (Mouhamed) merge les PR ; Claude ouvre des PR avec une CI verte (API REST `gh api .../pulls`), sans réécrire l'historique.
- Ne jamais demander mots de passe, clés SSH ni contenu de `.env`. Claude n'a pas accès SSH : je lance les commandes serveur.
- Écrans mobiles : suivre les maquettes V3 du canevas (artifact 9585721d-…) et comparer avec des captures avant de livrer.
- Réponses en français, courtes.

## Où sont les informations
- `docs/PLAN-lot2.md` : tâches du lot 2 et ordre.
- `docs/PLAN-lot-backoffice.md` : lot « Back office complet » (périmètre, tâches BO-T1 à BO-T12, décisions BO-D1 à BO-D7).
- `docs/questions-ouvertes.md` : toutes les décisions (toutes tranchées au 30/11).
- `docs/deploiement.md` : serveur, codes d'inscription (démo, Gmail).

## Serveur
Hostinger KVM 2 (1 mois, à renouveler fin décembre), IP 189.105.42.95, `walloo24.tech` :
bo., app., api. Déploiement automatique à chaque merge sur `main`.

## PR
Aucune en attente : #35, #36 et #37 sont mergées et déployées.

## Serveur : fait / à faire
- Fait : codes d'inscription en mode démo (`WALLOO_CODES_CANAL=demo`), e-mail ACME corrigé, parcours testé en ligne jusqu'à l'attestation.
- À faire plus tard : Gmail (facultatif) ; avant lancement : WhatsApp/SMS, vrai domaine, comptes marchands, `WALLOO_ATTESTATION_DEMONSTRATION=false`.

## Fait (lot 2)
Inscription (code démo/e-mail), frais d'opération, devis, pièces, paiement avec simulateur,
contrats et attestation PDF (QR code), écrans mobiles du devis à l'attestation fidèles aux maquettes V3,
Mes contrats (Renouveler), Mes simulations (suppression d'un devis), retour à l'accueil partout.
Déclaration de sinistre simplifiée (avancée du lot 3, P20) : Sinistres → 3 étapes + vérification, photos ; maquettes « Sinistres › … » du canevas. Suivi en back office (Activité › Sinistres : À traiter, En cours, Clos, message au client ; permission 40gs ou plateforme) et bouton « Ici » (position GPS).

## Reste à faire (lot 2), dans l'ordre
1. L2-T19 Mes objets (véhicules du client ; marque, modèle, fin de visite technique en facultatif, sauf exemples reçus).
2. L2-T11 Back office : contrats, paramétrage des frais, moyens et pièces.
3. Ensuite : L2-T12 attestation vérifiable (page publique du QR), L2-T15 « Un proche paie », L2-T8 annulation, L2-T13 conservation des pièces.
Reportés au lot 3 : code vendeur (L2-T17) et commission réseau (L2-T7).

## En attente de moi
Exemples de contrat et d'attestation (pour aligner le PDF et les champs du véhicule).
