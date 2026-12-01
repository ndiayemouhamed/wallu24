# Walloo24 mobile

Application Expo (React Native) du client. Voir le README à la racine pour le démarrage.

| Dossier | Contenu |
|---|---|
| `src/app/` | Écrans (Expo Router) : accueil, `bientot`, `simulation/` (branche, catégorie, voiture, formules, garanties, offres, aucune offre) |
| `src/ui/` | Couleurs, pictogrammes et composants de la maquette V3 |
| `src/simulation/` | Réponses gardées d'un écran à l'autre, règles de saisie, formules (P11), requête et classement des offres, cache des calculs |
| `src/api/` | Client typé (`schema.d.ts` généré) et classement des erreurs (réseau, attente, saisie, serveur) |
| `src/test/` | Tests Jest : règles, puis un fichier par écran |

Applications à installer (APK Android, iOS) : voir `docs/applications.md`.
