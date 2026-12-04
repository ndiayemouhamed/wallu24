# Mises à jour de l'application et feature flags

Trois mécanismes complémentaires.

| Besoin | Mécanisme | Qui agit |
|---|---|---|
| Livrer un écran, une correction (code JavaScript) | **Mise à jour silencieuse** (EAS Update, canal `production`) | Automatique à chaque fusion sur `main` |
| Allumer / éteindre une fonctionnalité, la déployer à 10 % des téléphones | **Feature flags** | Back office › Paramètres › Fonctionnalités de l'application |
| Imposer un nouvel APK après un changement natif | **Seuils de mise à jour** | Back office › Paramètres › Mises à jour de l'application |

Et à chaque nouvelle version, l'utilisateur est **notifié dans l'application** (« Quoi de neuf ? »).

## 1. Mise à jour silencieuse (OTA)

- `expo-updates` est configuré dans `mobile/app.json` (`runtimeVersion` : politique `fingerprint`, vérification au lancement) ; les profils `preview` et `production` de `eas.json` écoutent le canal `production`.
- Workflow `.github/workflows/mise-a-jour-silencieuse.yml` : après chaque CI verte sur `main` qui touche `mobile/` (ou `api/openapi.yaml`), `eas update --channel production --environment production`. Lancement manuel possible (Actions › *Run workflow*, avec un message).
- Côté téléphone (`mobile/src/application/miseAJourSilencieuse.ts`) : téléchargement en arrière-plan au lancement et au retour au premier plan ; application au lancement suivant, ou tout de suite si l'application revient après **plus d'une heure** d'absence. Aucune erreur visible ; rien en mode développement, en Expo Go ou en web.
- La version web (PWA) n'en a pas besoin : elle est redéployée avec le serveur.

**Mise en route (une fois)** : construire et distribuer un APK qui contient `expo-updates` (workflow *APK Android* ou *Applications à installer*). Les APK installés avant ne reçoivent pas de mises à jour silencieuses : régler le build conseillé (§ 3) pour inviter leurs utilisateurs à installer le nouveau.

**Changement natif** (nouvelle dépendance native, modification d'`app.json`) : l'empreinte change, l'update ne vise plus les APK installés. Construire un nouvel APK, puis régler le build conseillé ou minimum.

## 2. Feature flags

- Table `contenu.fonctionnalite` (V29) ; API `GET /application/configuration` (publique) et `/application/fonctionnalites` (plateforme).
- Règle : active si *activée*, plateforme cochée, version de l'application ≥ version minimale, et téléphone dans le pourcentage (tirage stable `CRC32(code:appareil) mod 100` : augmenter le pourcentage garde les téléphones déjà servis).
- Dans l'application :

  ```tsx
  import { useFonctionnalite } from '../application/ContexteApplication';
  const nouveauParcours = useFonctionnalite('nouveau_parcours');
  ```

  Par défaut `false` (code inconnu, serveur injoignable au premier lancement). La dernière configuration est gardée sur le téléphone pour les lancements sans réseau. Relue au lancement et au retour au premier plan.
- Le code JavaScript d'une fonctionnalité doit déjà être livré (mise à jour silencieuse) avant qu'on l'allume. Supprimer le flag et son test dans le code une fois la fonctionnalité généralisée.

## 3. Seuils de mise à jour (nouvel APK)

Par plateforme : **build minimum** (en dessous : écran bloquant « Mise à jour nécessaire ») et **build conseillé** (en dessous : feuille « Nouvelle version disponible », avec « Plus tard ») et **lien** de téléchargement (vide : dernière version Expo, voir ci-dessous). Le build est le `versionCode` Android (incrémenté par EAS à chaque compilation) ou le `buildNumber` iOS. Vide : aucune demande.

### Lien vers la dernière version Expo (phase de test)

Expo n'a pas de lien stable « dernière version » : chaque build a sa page. Le backend la retrouve sur l'API d'Expo (dernier build terminé, distribution interne) et expose un **lien fixe** : `https://api.walloo24.tech/application/telechargement/android` (redirection vers la page d'installation du dernier build).

- **Lien vide au back office** (conseillé pendant les tests) : « Mettre à jour » ouvre ce lien fixe, et la dernière version Expo est **proposée automatiquement** dès que son numéro de build dépasse celui du téléphone. L'écran du back office affiche le dernier build trouvé.
- Lien renseigné : il est utilisé tel quel, sans proposition automatique.
- **Mise en place (une fois)** : créer un robot Expo en lecture (expo.dev › Account settings › Robots, rôle *Viewer*), puis ajouter `WALLOO_EXPO_JETON=<jeton>` dans `/opt/walloo24/.env` sur le serveur et relancer (`docker compose up -d`). Sans jeton, seul le lien du back office fonctionne.
- Les APK construits par le workflow *APK Android (sans file d'attente)* (`--local`) ne sont pas envoyés sur Expo : seuls ceux du workflow *Applications à installer* apparaissent.

## 4. « Quoi de neuf ? » à chaque nouvelle version

- Notes dans `mobile/src/application/nouveautes.ts`. **À chaque changement visible** : ajouter une entrée en tête avec une version plus grande et 1 à 4 phrases simples. La version affichée dans Paramètres et envoyée aux statistiques est celle de la première entrée.
- Au premier lancement d'une nouvelle version (après mise à jour silencieuse ou nouvel APK), la feuille liste les nouveautés depuis la dernière version vue, une seule fois. Rien n'est montré au tout premier lancement de l'application.
- Ne pas modifier `version` dans `app.json` pour une simple mise à jour : elle entre dans l'empreinte native.
