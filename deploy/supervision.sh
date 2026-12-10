#!/usr/bin/env bash
# Prépare la supervision (Prometheus, Loki, Grafana) avant « docker compose up », lancé par le
# workflow « Déploiement » à chaque mise à jour :  ./supervision.sh
# Complète .env si besoin (mot de passe des métriques, adresse supervision.<domaine>, destinataire
# des alertes) et écrit les fichiers lus par Prometheus. Ne touche à rien d'autre.
set -euo pipefail
cd "${WALLOO_DOSSIER:-/opt/walloo24}"

valeur() { sed -n "s/^$1=//p" .env | tail -1; }
ajouter() { grep -q "^$1=" .env || echo "$1=$2" >> .env; }

domaine=$(valeur DOMAINE_SITE)
[ -n "$domaine" ] || domaine=$(valeur DOMAINE_BO | sed 's/^bo\.//')
ajouter WALLOO_METRIQUES_MOT_DE_PASSE "$(openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c 32)"
ajouter DOMAINE_SUPERVISION "supervision.$domaine"
ajouter ALERTE_EMAIL "$(valeur ACME_EMAIL)"

mkdir -p supervision/textfile
# Lu par Prometheus (utilisateur « nobody » dans son conteneur).
( umask 022; printf '%s' "$(valeur WALLOO_METRIQUES_MOT_DE_PASSE)" > supervision/metriques-mot-de-passe )

# Adresses sondées en HTTPS depuis le serveur (disponibilité et certificats).
{
  echo "# Écrit par supervision.sh"
  echo "- targets:"
  for cle in DOMAINE_SITE DOMAINE_BO DOMAINE_APP; do
    v=$(valeur $cle); [ -n "$v" ] && echo "    - https://$v/"
  done
  v=$(valeur DOMAINE_API); [ -n "$v" ] && echo "    - https://$v/actuator/health"
} > supervision/cibles-sondes.yml
echo "Supervision prête : https://$(valeur DOMAINE_SUPERVISION)"
