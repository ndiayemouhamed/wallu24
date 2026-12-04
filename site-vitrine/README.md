# Site vitrine

Landing page publique de Walloo24, en HTML et CSS statiques (aucun script, aucun style en ligne). Maquette : canevas « Walloo24 — Nouveau Design », page « Site web ».

```bash
docker compose up --build site    # http://localhost:8083
```

Sans Docker, ouvrir `index.html` dans un navigateur suffit (sauf le lien « Se connecter », redirigé par nginx).

| Fichier | Rôle |
|---|---|
| `index.html`, `styles.css` | La page |
| `fonts/` | Montserrat variable (licence OFL), servie par le site : la politique de sécurité refuse les polices externes |
| `medias/` | Vidéo de 30 s et son image d'aperçu |
| `images/` | Favicon et QR code fictif |
| `docker/` | Configuration nginx et en-têtes de sécurité |

Variable : `WALLOO_URL_APP`, adresse de l'application web vers laquelle `/connexion` et `/app` redirigent (par défaut `http://localhost:8082`).

Boutons de téléchargement : Android mène au build Expo (APK) ; iPhone ouvre l'application web (`/app`) ; le QR code pointe vers https://app.walloo24.tech.

## À remplacer avant la mise en ligne

- Noms et logos d'assureurs : fictifs (Kora, Baobab, Jàmm…), à remplacer par les partenaires signés et leurs logos officiels.
- Prix de l'écran des offres : exemples.
- Lien Android : build Expo de test, à remplacer par Google Play à la publication ; iPhone : App Store à la publication.
- Liens CG et Confidentialité.
