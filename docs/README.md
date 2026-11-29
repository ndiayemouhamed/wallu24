# Documents de référence Walloo24

Copie des documents du Drive du projet (état au 29/11/2026). Ce sont les **sources d'origine** : on ne les modifie pas ici. Toute hypothèse prise pendant le développement va dans `questions-ouvertes.md`.

| Dossier | Contenu |
|---|---|
| `specs/` | Spécifications fonctionnelles (v2.0), arborescence du menu back office, validation des attributs (opérateur, réseau), cartographie fonctionnelle |
| `architecture/` | Document d'architecture d'origine (Java 11, microservices) et schéma des modèles de simulation (draw.io) |
| `rbac/` | `profiles.json` (9 profils), `roles.json` (42 rôles), `permissions.json` (135 permissions) |
| `catalogue/` | Données de référence : branches, sous-branches, garanties, compagnies, jeu de données de simulation |
| `tarification/` | Barèmes RC Auto (NSIA, AXA), classeurs et documents de calcul de la prime Auto |

## Points connus dans les données

- `catalogue/*.json` : les fichiers commencent par une ligne de commentaire `// #### ... ####`. Ce n'est pas du JSON strict (JSONC). Il faut retirer les lignes `//` avant de les lire.
- `catalogue/donnees-simulation.json` regroupe **8 sections successives** (CA, Branche générique, Branche, Sous-branche générique, Garanties générique, Sous-branche, Garanties), chacune sous son titre `//`. Ce n'est pas un document JSON unique.
- `catalogue/garanties_generic.json` contient une **erreur de syntaxe** (ligne 66 : `"actif"` sans valeur). La section équivalente dans `donnees-simulation.json` est à comparer.
- `rbac/profiles.json` : le profil `CLIENT` référence un rôle `ANALYSE_ClIENT` (faute de casse) qui n'existe pas ; le rôle `ANALYSE_CLIENT` n'est utilisé par aucun profil.
- Rôles quasi doublons : `PILOTER_CONTRAT` / `PILOTER_CONTRATS`, `OP_CONTRAT` / `PILOTER_OP_CONTRATS`.

## Non copié

Le cours PDF « Assurance automobile » (1,4 Mo) et les doublons de fichiers de tarif (`Table Tarif RC AUTO (Cat1) (1).docx`) sont restés sur le Drive.
