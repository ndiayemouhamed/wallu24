#!/usr/bin/env bash
# Met à jour la préproduction (recette) sur le serveur de production, lancé par le workflow
# « Déploiement » avant la production :  ./recette.sh <version>
# Dossier : /opt/walloo24/recette (base, stockage et secrets séparés de la production).
# Au premier lancement : crée recette/.env (secrets générés ici, jamais affichés ; même compte
# administrateur que la production), puis branche recette-bo, recette-app et recette-api.<domaine>
# sur le Caddy de la production (caddy.d/recette.caddy).
set -euo pipefail
VERSION=${1:?Usage : recette.sh <version>}
PROD=${WALLOO_DOSSIER:-/opt/walloo24}
RECETTE=$PROD/recette
cd "$PROD"

valeur() { sed -n "s/^$1=//p" "$2" | tail -1; }
aleatoire() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "$1"; }

mkdir -p "$RECETTE/postgres-init" caddy.d
docker network inspect walloo24-public >/dev/null 2>&1 || docker network create walloo24-public >/dev/null
cp docker-compose.recette.yml "$RECETTE/docker-compose.yml"
cp postgres-init/* "$RECETTE/postgres-init/"
chmod 755 "$RECETTE/postgres-init" "$RECETTE"/postgres-init/*

if [ ! -f "$RECETTE/.env" ]; then
  domaine=$(valeur DOMAINE_SITE .env)
  [ -n "$domaine" ] || domaine=$(valeur DOMAINE_BO .env | sed 's/^bo\.//')
  ( umask 077
    cat > "$RECETTE/.env" <<FIN
# Généré par recette.sh le $(date +%F). Préproduction : données de test uniquement.
DOMAINE_BO=recette-bo.$domaine
DOMAINE_APP=recette-app.$domaine
DOMAINE_API=recette-api.$domaine
WALLOO_DB_OWNER_USER=walloo_owner
WALLOO_DB_OWNER_PASSWORD=$(aleatoire 32)
WALLOO_DB_APP_USER=walloo_app
WALLOO_DB_APP_PASSWORD=$(aleatoire 32)
WALLOO_JWT_SECRET=$(aleatoire 64)
WALLOO_ADMIN_LOGIN=$(valeur WALLOO_ADMIN_LOGIN .env)
WALLOO_ADMIN_MOT_DE_PASSE=$(valeur WALLOO_ADMIN_MOT_DE_PASSE .env)
WALLOO_S3_CLE_ACCES=walloo
WALLOO_S3_CLE_SECRETE=$(aleatoire 32)
ANTHROPIC_API_KEY=$(valeur ANTHROPIC_API_KEY .env)
OLLAMA_API_KEY=$(valeur OLLAMA_API_KEY .env)
FIN
  )
  echo "Préproduction créée : $RECETTE/.env"
fi

# Sentry : mêmes projets que la production (environnement « recette »), DSN recopiés à chaque passage.
sed -i '/^SENTRY_DSN_/d' "$RECETTE/.env"
grep '^SENTRY_DSN_' .env >> "$RECETTE/.env" || true

cd "$RECETTE"
sed -i '/^WALLOO_VERSION=/d' .env && echo "WALLOO_VERSION=$VERSION" >> .env
[ "${WALLOO_PULL:-oui}" = non ] || docker compose pull --quiet   # non : images locales (CI)
docker compose up --detach --wait --wait-timeout 300 --remove-orphans

# Adresses publiques de la recette, servies par le Caddy de la production.
bo=$(valeur DOMAINE_BO .env)
app=$(valeur DOMAINE_APP .env)
api=$(valeur DOMAINE_API .env)
cat > "$PROD/caddy.d/recette.caddy" <<FIN
# Écrit par recette.sh : préproduction, jamais indexée par les moteurs de recherche.
(recette) {
	import commun
	header X-Robots-Tag "noindex, nofollow"
}

$bo {
	import recette
	reverse_proxy recette-backoffice:8080
}

$app {
	import recette
	reverse_proxy recette-mobile-web:8080
}

$api {
	import recette
	reverse_proxy recette-backend:8080
}
FIN
cd "$PROD"
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
docker compose -f "$RECETTE/docker-compose.yml" ps
echo "Préproduction $VERSION en ligne : https://$bo et https://$app"
