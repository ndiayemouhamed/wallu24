-- Journal des parcours de l'application (statistiques d'usage).
--
-- Un événement par action de l'utilisateur dans l'application mobile (écran vu, simulation lancée,
-- paiement réussi…). Pas de données personnelles dans les propriétés : l'application envoie un
-- identifiant d'appareil aléatoire et un identifiant de session ; le compte n'est renseigné que si
-- l'utilisateur est connecté (jeton présenté).
CREATE SCHEMA IF NOT EXISTS statistique;
GRANT USAGE ON SCHEMA statistique TO ${app_role};
ALTER DEFAULT PRIVILEGES IN SCHEMA statistique GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${app_role};

CREATE TABLE statistique.evenement (
    id          uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    survenu_le  timestamptz  NOT NULL,
    recu_le     timestamptz  NOT NULL DEFAULT now(),
    nom         varchar(60)  NOT NULL CONSTRAINT evenement_nom_format CHECK (nom ~ '^[a-z][a-z0-9_]{1,59}$'),
    appareil_id uuid         NOT NULL,
    session_id  uuid         NOT NULL,
    compte_id   uuid,
    plateforme  varchar(10)  NOT NULL CONSTRAINT evenement_plateforme CHECK (plateforme IN ('ios', 'android', 'web')),
    version_app varchar(20),
    ecran       varchar(120),
    proprietes  jsonb        NOT NULL DEFAULT '{}'::jsonb
        CONSTRAINT evenement_proprietes_objet CHECK (jsonb_typeof(proprietes) = 'object')
);

CREATE INDEX evenement_date_idx ON statistique.evenement (survenu_le);
CREATE INDEX evenement_nom_idx ON statistique.evenement (nom, survenu_le);

-- Activité des comptes : chaque ouverture de l'application renouvelle le jeton (refresh).
CREATE INDEX IF NOT EXISTS refresh_token_emis_idx ON iam.refresh_token (emis_le);
