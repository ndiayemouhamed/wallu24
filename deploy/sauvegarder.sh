#!/usr/bin/env bash
# Sauvegarde quotidienne (cron installé par installer-serveur.sh) : base PostgreSQL et logos.
# 1. Copie locale dans /opt/walloo24/sauvegardes, gardée 14 jours.
# 2. Si SAUVEGARDE_S3_* est renseigné dans .env : copie chiffrée (rclone crypt) vers un stockage S3
#    hors du serveur, gardée SAUVEGARDE_S3_JOURS jours (90 par défaut), puis relecture de la copie
#    distante pour vérifier qu'elle se restaure (pg_restore --list).
# 3. En cas d'échec : e-mail à ALERTE_EMAIL par le SMTP déjà configuré (SMTP_*).
# Le disque entier est en plus sauvegardé chaque jour par OVH (offre VPS).
set -Eeuo pipefail
cd "${WALLOO_DOSSIER:-/opt/walloo24}"
# shellcheck disable=SC1091
source .env

horodatage=$(date +%F-%H%M)
etape="démarrage"

alerter() {
  local code=$?
  echo "ÉCHEC de la sauvegarde $horodatage (étape : $etape, code $code)." >&2
  if [ -n "${ALERTE_EMAIL:-}" ] && [ -n "${SMTP_HOTE:-}" ]; then
    local message
    message=$(mktemp)
    printf 'From: %s\r\nTo: %s\r\nSubject: [Walloo24] Sauvegarde en ECHEC (%s)\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nLa sauvegarde %s a échoué (étape : %s, code %s).\r\nServeur : %s\r\nJournal : /opt/walloo24/sauvegardes/journal.log\r\n' \
      "${SMTP_UTILISATEUR:-walloo24@localhost}" "$ALERTE_EMAIL" "$(hostname)" "$horodatage" "$etape" "$code" "$(hostname)" > "$message"
    local tls=(--ssl-reqd)
    [ "${SMTP_TLS:-oui}" = "non" ] && tls=()
    local auth=()
    [ -n "${SMTP_UTILISATEUR:-}" ] && auth=(--user "$SMTP_UTILISATEUR:${SMTP_MOT_DE_PASSE:-}")
    curl -sS "${tls[@]}" "${auth[@]}" --url "smtp://$SMTP_HOTE:${SMTP_PORT:-587}" \
      --mail-from "${SMTP_UTILISATEUR:-walloo24@localhost}" --mail-rcpt "$ALERTE_EMAIL" \
      --upload-file "$message" || echo "Alerte e-mail non envoyée." >&2
    rm -f "$message"
  fi
  exit "$code"
}
trap alerter ERR

dossier=sauvegardes
mkdir -p "$dossier"
base="base-$horodatage.dump"
objets="objets-$horodatage.tgz"

etape="export de la base"
docker compose exec -T postgres pg_dump -U "$WALLOO_DB_OWNER_USER" -d walloo -Fc > "$dossier/$base"
test -s "$dossier/$base"

etape="archive des logos"
docker run --rm -v walloo24_objets:/data:ro -v "$PWD/$dossier:/sortie" busybox:1.38 \
  tar czf "/sortie/$objets" -C /data .

find "$dossier" -type f \( -name 'base-*' -o -name 'objets-*' \) -mtime +14 -delete

if [ -n "${SAUVEGARDE_S3_SEAU:-}" ]; then
  etape="lecture de la configuration S3"
  for variable in SAUVEGARDE_S3_ADRESSE SAUVEGARDE_S3_CLE_ACCES SAUVEGARDE_S3_CLE_SECRETE SAUVEGARDE_PHRASE_CHIFFREMENT; do
    [ -n "${!variable:-}" ] || { echo "$variable manque dans .env." >&2; false; }
  done
  # rclone tourne dans un conteneur : rien à installer sur le serveur. Les secrets passent par
  # l'environnement (-e NOM sans valeur), jamais par la ligne de commande visible dans « ps ».
  export RCLONE_CONFIG_DISTANT_TYPE=s3 RCLONE_CONFIG_DISTANT_PROVIDER=Other \
    RCLONE_CONFIG_DISTANT_ENDPOINT="$SAUVEGARDE_S3_ADRESSE" \
    RCLONE_CONFIG_DISTANT_REGION="${SAUVEGARDE_S3_REGION:-us-east-1}" \
    RCLONE_CONFIG_DISTANT_ACCESS_KEY_ID="$SAUVEGARDE_S3_CLE_ACCES" \
    RCLONE_CONFIG_DISTANT_SECRET_ACCESS_KEY="$SAUVEGARDE_S3_CLE_SECRETE" \
    RCLONE_CONFIG_DISTANT_NO_CHECK_BUCKET=true \
    RCLONE_CONFIG_CHIFFRE_TYPE=crypt \
    RCLONE_CONFIG_CHIFFRE_REMOTE="distant:$SAUVEGARDE_S3_SEAU/walloo24"
  rclone() {
    docker run --rm -i --network "${SAUVEGARDE_RESEAU:-bridge}" -v "$PWD/$dossier:/data" \
      -e RCLONE_CONFIG_DISTANT_TYPE -e RCLONE_CONFIG_DISTANT_PROVIDER -e RCLONE_CONFIG_DISTANT_ENDPOINT \
      -e RCLONE_CONFIG_DISTANT_REGION -e RCLONE_CONFIG_DISTANT_ACCESS_KEY_ID \
      -e RCLONE_CONFIG_DISTANT_SECRET_ACCESS_KEY -e RCLONE_CONFIG_DISTANT_NO_CHECK_BUCKET \
      -e RCLONE_CONFIG_CHIFFRE_TYPE -e RCLONE_CONFIG_CHIFFRE_REMOTE -e RCLONE_CONFIG_CHIFFRE_PASSWORD \
      rclone/rclone:1.71 "$@"
  }
  etape="préparation de la clé de chiffrement"
  RCLONE_CONFIG_CHIFFRE_PASSWORD=$(printf '%s' "$SAUVEGARDE_PHRASE_CHIFFREMENT" \
    | docker run --rm -i rclone/rclone:1.71 obscure -)
  export RCLONE_CONFIG_CHIFFRE_PASSWORD

  etape="envoi vers le stockage S3"
  rclone copy "/data/$base" chiffre:
  rclone copy "/data/$objets" chiffre:

  etape="relecture de la copie distante"
  rclone copyto "chiffre:$base" "/data/.verification.dump"
  cmp "$dossier/$base" "$dossier/.verification.dump"
  docker compose exec -T postgres pg_restore --list < "$dossier/.verification.dump" > /dev/null
  rm -f "$dossier/.verification.dump"

  etape="nettoyage du stockage S3"
  rclone delete chiffre: --min-age "${SAUVEGARDE_S3_JOURS:-90}d"
  echo "Copie chiffrée envoyée et relue : $SAUVEGARDE_S3_SEAU/walloo24."
fi

# Heure de la dernière réussite, lue par la supervision (alerte au-delà de 26 heures).
if [ -d supervision/textfile ]; then
  printf '# HELP walloo_sauvegarde_derniere_reussite_timestamp_seconds Dernière sauvegarde réussie.\n# TYPE walloo_sauvegarde_derniere_reussite_timestamp_seconds gauge\nwalloo_sauvegarde_derniere_reussite_timestamp_seconds %s\n' \
    "$(date +%s)" > supervision/textfile/sauvegarde.prom.tmp
  mv supervision/textfile/sauvegarde.prom.tmp supervision/textfile/sauvegarde.prom
fi
echo "Sauvegarde $horodatage terminée."
