# Codes d'erreur de l'API

Toute erreur est renvoyée au format RFC 9457 (`application/problem+json`) avec, en plus des champs standard, un `code` stable et, si utile, une liste `erreurs` (`champ`, `message`). Les clients décident à partir du `code`, jamais du texte.

- `type` vaut `urn:walloo24:erreur:<code en kebab-case>` (ex. `urn:walloo24:erreur:categorie-non-supportee`).
- `title` est fixe pour un code donné (colonne « Titre ») ; `detail` décrit l'occurrence.
- Source de vérité côté serveur : l'énumération `sn.walloo.common.api.CodeErreur`. Le test `CodeErreurContratTest` vérifie qu'elle correspond exactement à ce tableau et au schéma `CodeErreur` de `openapi.yaml`.

| Code | HTTP | Titre | Quand |
|---|---|---|---|
| `REQUETE_INVALIDE` | 400 | Requête invalide | Corps JSON illisible, paramètre d'un mauvais type, en-tête manquant |
| `VALIDATION_ECHOUEE` | 400 | Données invalides | Un ou plusieurs champs ne respectent pas le contrat ; détail dans `erreurs` |
| `NON_AUTHENTIFIE` | 401 | Authentification requise | Jeton absent, expiré ou invalide |
| `IDENTIFIANTS_INVALIDES` | 401 | Identifiants invalides | Tout échec de connexion : identifiant inconnu, secret faux, compte bloqué ou inactif (message neutre, A2) |
| `REFRESH_TOKEN_INVALIDE` | 401 | Session expirée | Refresh token inconnu, expiré, révoqué ou déjà utilisé |
| `ACCES_REFUSE` | 403 | Accès refusé | Le compte n'a pas la permission requise |
| `RESSOURCE_INTROUVABLE` | 404 | Ressource introuvable | Inexistante, ou appartenant à un autre opérateur (R4) |
| `METHODE_NON_SUPPORTEE` | 405 | Méthode non supportée | Méthode HTTP non prévue sur ce chemin |
| `VALEUR_DEJA_UTILISEE` | 409 | Valeur déjà utilisée | Champ unique déjà pris (email, ninéa, registre, code…) ; champ dans `erreurs` |
| `CONFLIT_VERSION` | 409 | Modification concurrente | `version` envoyée différente de la version enregistrée |
| `FICHIER_TROP_VOLUMINEUX` | 413 | Fichier trop volumineux | Logo au-delà de 1 Mo (O7) |
| `TYPE_MEDIA_NON_SUPPORTE` | 415 | Type de contenu non supporté | `Content-Type` autre que `application/json` ; pour un logo, autre que PNG, JPEG ou SVG (O7) |
| `CATEGORIE_NON_SUPPORTEE` | 422 | Catégorie non prise en charge | Aucun barème pour cette catégorie de véhicule (T3) |
| `DATE_DEBUT_INVALIDE` | 422 | Date de début invalide | Date de début antérieure à aujourd'hui, fuseau Africa/Dakar (T9) |
| `GARANTIE_INCONNUE` | 422 | Garantie inconnue | Code de garantie absent du catalogue de la branche |
| `GARANTIE_RC_OBLIGATOIRE` | 422 | Responsabilité civile obligatoire | La liste des garanties demandées ne contient pas `RC` (S5) |
| `COMPAGNIE_INCONNUE` | 422 | Compagnie inconnue | Code de compagnie inconnu ou inactif dans le filtre `compagnies` |
| `CODE_SMS_INVALIDE` | 422 | Code incorrect | Code reçu par SMS faux lors d'une inscription ; le détail donne le nombre d'essais restants |
| `CODE_SECRET_INCORRECT` | 422 | Code secret incorrect | Code secret faux dans les paramètres du compte (changement du code, suppression) ; au 3ᵉ, compte bloqué 15 minutes (A2) |
| `INSCRIPTION_EXPIREE` | 422 | Inscription expirée | Inscription inconnue, terminée, ou dont le code a expiré (10 minutes) ou a été faux 5 fois : recommencer |
| `INSCRIPTION_NON_VERIFIEE` | 422 | Numéro non vérifié | Choix du code secret avant d'avoir saisi le bon code reçu par SMS |
| `OFFRE_INCOMPLETE` | 422 | Offre incomplète | La compagnie choisie n'accorde pas toutes les garanties demandées (S7) : pas de devis |
| `DEVIS_EXPIRE` | 422 | Devis expiré | Devis de plus de 30 minutes (P6) : refaire le calcul |
| `PIECE_MANQUANTE` | 422 | Pièce manquante | Paiement demandé alors qu'une pièce exigée n'est pas déposée (P12) ; types manquants dans `erreurs` |
| `MOYEN_PAIEMENT_NON_AUTORISE` | 422 | Moyen de paiement non autorisé | Moyen non proposé pour cette vente (P3) |
| `CODE_VENDEUR_INVALIDE` | 422 | Code vendeur invalide | Code vendeur inconnu ou réseau inactif (P22) |
| `CODE_PROMO_INVALIDE` | 422 | Code promo invalide | Code promo ou de parrainage inconnu, expiré, pas encore valable, épuisé, ou parrainage impossible (propre code, déjà un parrain, déjà client) ; la raison est dans le détail |
| `VEHICULE_DEJA_ASSURE` | 409 | Véhicule déjà assuré | Le véhicule a déjà un contrat actif ou programmé sur une période qui chevauche (P5) |
| `PAIEMENT_DEJA_CONFIRME` | 409 | Paiement déjà confirmé | Le devis est déjà payé : un contrat existe |
| `SIGNATURE_INVALIDE` | 401 | Signature invalide | Notification de prestataire sans signature HMAC valide |
| `PRODUIT_INCOMPLET` | 422 | Produit incomplet | Activation d'un produit (back office) sans responsabilité civile accordée, sans catégorie ou sans barème RC pour une catégorie proposée |
| `CONTROLE_TARIF_REQUIS` | 422 | Contrôle des tarifs requis | Publication d'une version de tarif sans simulation de contrôle sur son contenu actuel, avec une anomalie bloquante, ou sans confirmation d'un écart de prime de plus de 10 % (BO-D2) |
| `CONTRAT_NON_ANNULABLE` | 409 | Contrat non annulable | Annulation d'un contrat déjà annulé ou expiré (BO-T8) |
| `CARTE_GRISE_ILLISIBLE` | 422 | Carte grise illisible | Lecture automatique : les photos ne montrent pas une carte grise lisible (floue, coupée, autre document) |
| `TROP_DE_REQUETES` | 429 | Trop de requêtes | Limite de débit atteinte ; en-tête `Retry-After` |
| `LECTURE_INDISPONIBLE` | 503 | Lecture indisponible | Lecture automatique de la carte grise non configurée ou service de lecture en panne ; le client saisit à la main |
| `ERREUR_INTERNE` | 500 | Erreur interne | Erreur inattendue ; aucun détail technique renvoyé, trace dans les journaux |

Les erreurs 401 et 429 levées par la chaîne de sécurité (T5) et le limiteur de débit (T10) passent par des filtres, pas par le gestionnaire MVC : ils devront écrire le même format.
