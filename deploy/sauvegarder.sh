#!/usr/bin/env bash
# Sauvegarde quotidienne (cron installé par installer-serveur.sh) : base PostgreSQL et logos.
# Conservation 14 jours dans /opt/walloo24/sauvegardes. Le disque entier est en plus
# sauvegardé chaque jour par OVH (sauvegarde automatique incluse dans l'offre VPS).
set -euo pipefail
cd "${WALLOO_DOSSIER:-/opt/walloo24}"
# shellcheck disable=SC1091
source .env
dossier=sauvegardes
horodatage=$(date +%F-%H%M)
mkdir -p "$dossier"
docker compose exec -T postgres pg_dump -U "$WALLOO_DB_OWNER_USER" -d walloo -Fc > "$dossier/base-$horodatage.dump"
docker run --rm -v walloo24_objets:/data:ro -v "$PWD/$dossier:/sortie" busybox:1.37 \
  tar czf "/sortie/objets-$horodatage.tgz" -C /data .
find "$dossier" -type f -mtime +14 -delete
echo "Sauvegarde $horodatage terminée."
