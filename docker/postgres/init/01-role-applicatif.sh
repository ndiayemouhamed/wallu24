#!/bin/sh
# Exécuté une seule fois, à la création du volume PostgreSQL.
# POSTGRES_USER (propriétaire, utilisé par Flyway) est créé par l'image officielle ;
# ce script ajoute le rôle applicatif, qui n'a que des droits DML (accordés par la migration V1).
set -eu
: "${WALLOO_DB_APP_USER:?WALLOO_DB_APP_USER manquant}"
: "${WALLOO_DB_APP_PASSWORD:?WALLOO_DB_APP_PASSWORD manquant}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
     -v app_user="$WALLOO_DB_APP_USER" -v app_password="$WALLOO_DB_APP_PASSWORD" <<'SQL'
CREATE ROLE :"app_user" LOGIN PASSWORD :'app_password';
GRANT CONNECT ON DATABASE :"DBNAME" TO :"app_user";
SQL
