# Applications à installer (APK Android, iOS)

Construites par EAS Build (serveurs d'Expo) avec le profil `preview` de `mobile/eas.json`,
branchées sur `https://api.walloo24.tech`. Workflow : `.github/workflows/applications.yml`.

## Mise en place (une fois)

1. Créer un compte gratuit sur https://expo.dev.
2. expo.dev > *Account settings* > *Access tokens* > *Create token*.
3. GitHub > dépôt > *Settings* > *Environments* > `production` > *Add environment secret* :
   nom `EXPO_TOKEN`, valeur = le jeton. (Ne le communiquer à personne.)

## Android (APK)

### Rapide, conseillé : sur GitHub (environ 20 min, sans file d'attente)

GitHub > *Actions* > **APK Android (sans file d'attente)** > *Run workflow*.
À la fin : page du lancement > *Summary* > *Artifacts* > `walloo24-apk-…` (un .zip contenant
`walloo24.apk`). Copier l'APK sur le téléphone (WhatsApp, Drive, câble) et l'ouvrir pour l'installer.

### Par Expo (file d'attente gratuite, parfois plus d'une heure)

GitHub > *Actions* > **Applications à installer** > *Run workflow* > plateforme `android`.

Après 10 à 30 min : expo.dev > projet **walloo24** > *Builds* > la compilation > *Install*
(ou le QR code). Sur le téléphone, autoriser l'installation depuis cette source.
Le lien peut être envoyé à n'importe quel testeur.

## iOS

Apple impose un compte **Apple Developer** (99 $/an) ; sans lui, pas d'installation directe.

Le premier build iOS est interactif (connexion Apple, création des certificats, enregistrement
des iPhone de test) et se lance depuis un ordinateur :

```sh
cd mobile
npx eas-cli@latest device:create   # chaque testeur ouvre le lien reçu sur son iPhone
npx eas-cli@latest build -p ios --profile preview
```

Ensuite, le workflow avec la plateforme `ios` ou `all` suffit. Seuls les iPhone enregistrés
peuvent installer l'application ; pour plus de testeurs, passer par TestFlight (profil `production`).
