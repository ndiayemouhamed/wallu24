# Codes d'erreur de l'API

Toute erreur est renvoyée au format RFC 9457 (`application/problem+json`) avec, en plus des champs standard, un `code` stable et, si utile, une liste `erreurs` (`champ`, `message`). Les clients décident à partir du `code`, jamais du texte.

- `type` vaut `urn:walloo24:erreur:<code en kebab-case>` (ex. `urn:walloo24:erreur:duree-non-supportee`).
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
| `TYPE_MEDIA_NON_SUPPORTE` | 415 | Type de contenu non supporté | `Content-Type` autre que `application/json` |
| `CATEGORIE_NON_SUPPORTEE` | 422 | Catégorie non prise en charge | Catégorie de véhicule autre que 1 (T3) |
| `DUREE_NON_SUPPORTEE` | 422 | Durée non prise en charge | Durée autre que 12 mois (T1) |
| `PUISSANCE_HORS_BAREME` | 422 | Puissance hors barème | Puissance fiscale hors 1 à 50 CV (T4) |
| `DATE_DEBUT_INVALIDE` | 422 | Date de début invalide | Date de début avant le lendemain, fuseau Africa/Dakar (T9) |
| `GARANTIE_INCONNUE` | 422 | Garantie inconnue | Code de garantie absent du catalogue de la branche |
| `GARANTIE_RC_OBLIGATOIRE` | 422 | Responsabilité civile obligatoire | La liste des garanties demandées ne contient pas `RC` (S5) |
| `COMPAGNIE_INCONNUE` | 422 | Compagnie inconnue | Code de compagnie inconnu ou inactif dans le filtre `compagnies` |
| `TROP_DE_REQUETES` | 429 | Trop de requêtes | Limite de débit atteinte ; en-tête `Retry-After` |
| `ERREUR_INTERNE` | 500 | Erreur interne | Erreur inattendue ; aucun détail technique renvoyé, trace dans les journaux |

Les erreurs 401 et 429 levées par la chaîne de sécurité (T5) et le limiteur de débit (T10) passent par des filtres, pas par le gestionnaire MVC : ils devront écrire le même format.
