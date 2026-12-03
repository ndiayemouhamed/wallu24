#!/usr/bin/env bash
# Préparation d'un VPS Ubuntu 24.04 neuf pour Walloo24, à lancer une seule fois :
#   curl -fsSL https://raw.githubusercontent.com/ndiayemouhamed/wallu24/main/deploy/installer-serveur.sh \
#     | sudo bash -s -- walloo24.com contact@walloo24.com
# Installe Docker, le pare-feu et les mises à jour de sécurité, crée l'utilisateur « deploiement »
# utilisé par GitHub, génère tous les secrets dans /opt/walloo24/.env, puis affiche les 3 valeurs
# à coller dans GitHub. Relancer le script régénère seulement la clé de déploiement.
set -euo pipefail

DOMAINE=${1:?Usage : installer-serveur.sh <domaine> <email> [login-admin]}
EMAIL=${2:?Usage : installer-serveur.sh <domaine> <email> [login-admin]}
LOGIN_ADMIN=${3:-admin}
DOSSIER=/opt/walloo24
UTILISATEUR=deploiement

[ "$(id -u)" -eq 0 ] || { echo "À lancer avec sudo." >&2; exit 1; }

echo "==> Paquets système et mises à jour de sécurité automatiques"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q ca-certificates curl openssl ufw fail2ban unattended-upgrades
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "==> Docker"
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh
systemctl enable --now docker

echo "==> Pare-feu : SSH, HTTP et HTTPS seulement"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable
systemctl enable --now fail2ban

echo "==> Utilisateur $UTILISATEUR (déploiements GitHub)"
id "$UTILISATEUR" >/dev/null 2>&1 || useradd --create-home --shell /bin/bash "$UTILISATEUR"
usermod -aG docker "$UTILISATEUR"
install -d -m 700 -o "$UTILISATEUR" -g "$UTILISATEUR" "/home/$UTILISATEUR/.ssh"
cle=$(mktemp -d)
ssh-keygen -q -t ed25519 -N '' -C "github-actions-walloo24" -f "$cle/id"
install -m 600 -o "$UTILISATEUR" -g "$UTILISATEUR" "$cle/id.pub" "/home/$UTILISATEUR/.ssh/authorized_keys"
install -d -m 750 -o "$UTILISATEUR" -g "$UTILISATEUR" "$DOSSIER" "$DOSSIER/sauvegardes"
# Lisible par le conteneur PostgreSQL, qui n'est pas l'utilisateur de déploiement.
install -d -m 755 -o "$UTILISATEUR" -g "$UTILISATEUR" "$DOSSIER/postgres-init"

aleatoire() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
mot_de_passe_admin=""
if [ ! -f "$DOSSIER/.env" ]; then
  echo "==> Secrets de production ($DOSSIER/.env)"
  mot_de_passe_admin="$(aleatoire 6)-$(aleatoire 6)-$(aleatoire 6)"
  umask 077
  cat > "$DOSSIER/.env" <<FIN
# Généré par installer-serveur.sh le $(date +%F). Ne jamais copier ce fichier ailleurs.
DOMAINE_SITE=$DOMAINE
DOMAINE_BO=bo.$DOMAINE
DOMAINE_APP=app.$DOMAINE
DOMAINE_API=api.$DOMAINE
ACME_EMAIL=$EMAIL
WALLOO_DB_OWNER_USER=walloo_owner
WALLOO_DB_OWNER_PASSWORD=$(aleatoire 32)
WALLOO_DB_APP_USER=walloo_app
WALLOO_DB_APP_PASSWORD=$(aleatoire 32)
WALLOO_JWT_SECRET=$(aleatoire 64)
WALLOO_ADMIN_LOGIN=$LOGIN_ADMIN
WALLOO_ADMIN_MOT_DE_PASSE=$mot_de_passe_admin
WALLOO_S3_CLE_ACCES=walloo
WALLOO_S3_CLE_SECRETE=$(aleatoire 32)
FIN
  chown "$UTILISATEUR:$UTILISATEUR" "$DOSSIER/.env"
fi

echo "==> Sauvegarde quotidienne à 2 h 17"
echo "17 2 * * * $UTILISATEUR [ -x $DOSSIER/sauvegarder.sh ] && $DOSSIER/sauvegarder.sh >> $DOSSIER/sauvegardes/journal.log 2>&1" \
  > /etc/cron.d/walloo24-sauvegarde

ip=$(curl -4 -fsS https://api.ipify.org || hostname -I | awk '{print $1}')
cat <<FIN

================================================================================
 Serveur prêt. Dans GitHub : dépôt wallu24 > Settings > Environments > production
 > Add environment secret, créer ces 3 secrets (copier chaque valeur en entier) :
================================================================================

SERVEUR_HOTE
$ip

SERVEUR_EMPREINTE
$ip $(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)

SERVEUR_CLE_SSH
$(cat "$cle/id")

================================================================================
 DNS : trois enregistrements A vers $ip : bo.$DOMAINE, app.$DOMAINE et api.$DOMAINE
FIN
if [ -n "$mot_de_passe_admin" ]; then
  cat <<FIN
 Back office : https://bo.$DOMAINE
   login        : $LOGIN_ADMIN
   mot de passe : $mot_de_passe_admin   (affiché une seule fois : notez-le)
 Application (version web) : https://app.$DOMAINE
FIN
fi
echo "================================================================================"
rm -rf "$cle"
