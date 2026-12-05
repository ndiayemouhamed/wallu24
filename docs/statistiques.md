# Statistiques d'usage et journal des connexions

Deux écrans du back office, réservés à la plateforme (`ADMIN_PLATEFORME`), menu **Activité › Statistiques** :

| Écran | Source | Contenu |
|---|---|---|
| Statistiques d'usage (`/statistiques`) | base (comptes, sessions) + journal des parcours | utilisateurs connectés, visiteurs non connectés, nouveaux inscrits, ouvertures de l'application ; graphique d'activité par jour (export CSV) ; entonnoir de souscription ; écrans les plus vus |
| Journal des connexions (`/connexions`) | journal d'audit (`common.audit_event`) | connexions réussies et refusées (raison), blocages, déconnexions, jetons réutilisés ; heure, compte, canal, appareil, navigateur, adresse IP ; répartition par heure (Dakar) |

Les chiffres de ventes restent dans le **tableau de bord** (contrats et paiements).

## Définitions

- **Utilisateur connecté** (ex-« client actif ») : client qui a ouvert ou renouvelé une session dans la période (chaque ouverture de l'application renouvelle le jeton).
- **Visiteur non connecté** : appareil qui a utilisé l'application sans jamais se connecter dans la période (simulation sans compte, par exemple).
- **Appareil** : installation de l'application, connectée ou non (identifiant aléatoire gardé sur le téléphone).
- **Session** : une ouverture de l'application (identifiant aléatoire, renouvelé à chaque lancement).
- **Entonnoir** : nombre de sessions ayant atteint chaque étape, de la saisie du véhicule au paiement réussi ; « −x % » = sessions perdues depuis l'étape précédente.

## Journal des parcours (`POST /evenements`)

L'application envoie ses événements par lots (toutes les 10 s, dès 20 en attente, ou en passant en arrière-plan ; gardés en file sans réseau).

| Événement | Quand |
|---|---|
| `ecran_vu` | changement d'écran (chemin sans identifiant : `/contrats/:id`) |
| `simulation_commencee` | écran « Votre véhicule » ouvert (`prerempli` : renouvellement ou reprise) |
| `vehicule_renseigne` | véhicule complet, « Voir les prix » |
| `simulation_lancee` | tarifs calculés (« Prix affichés » dans le back office) |
| `offre_choisie` | bouton « Choisir » d'une offre (compagnie) |
| `devis_cree` | devis créé |
| `pieces_deposees` | pièces complètes, « Continuer » |
| `paiement_lance` | paiement demandé (moyen) |
| `paiement_reussi` / `paiement_echoue` | issue du paiement |
| `attestation_telechargee` | attestation téléchargée ou partagée |
| `inscription_terminee`, `connexion_reussie` | compte créé, connexion |

Ajouter un événement : `const noter = useJournal(); noter('mon_evenement', { cle: 'valeur' });` (mobile, `src/suivi`). Nom en `snake_case` ; l'ajouter au type `NomEvenement` et, s'il compte dans l'entonnoir, à `ETAPES` (backend et back office).

## Données personnelles

- Aucune donnée personnelle dans les événements : pas de téléphone, de nom ni d'immatriculation ; au plus 10 propriétés simples (contrôlé par le serveur).
- Le compte est rattaché à l'événement seulement si l'utilisateur est connecté.
- Les données restent sur le serveur de Walloo24 (aucun outil tiers).
- À prévoir : mention dans la politique de confidentialité de l'application (loi 2008-12, CDP) et durée de conservation (purge des événements de plus de 13 mois, par exemple).

## Adresse IP

Derrière Caddy et nginx, l'adresse du client est lue dans `X-Forwarded-For` (`server.forward-headers-strategy: native`), seulement quand la requête vient d'un relais du réseau interne.
