-- Comptes, profils attribués et sessions (refresh tokens) (PLAN T5).
--
-- Deux types d'identifiants sur un même compte (A4) : téléphone + PIN (mobile),
-- login + mot de passe (back office). Au moins un des deux est requis.
-- Les secrets ne sont jamais stockés en clair : PIN et mot de passe hachés en Argon2id (A1),
-- refresh token conservé sous forme d'empreinte SHA-256 uniquement.

CREATE TABLE iam.account (
    id                 uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    operateur_id       uuid,        -- null pour un compte plateforme ; référence vers organisation (T6)
    telephone          varchar(16)  UNIQUE
        CONSTRAINT account_telephone_e164 CHECK (telephone ~ '^\+[1-9][0-9]{7,14}$'),
    pin_hash           varchar(255),
    login              varchar(64),
    password_hash      varchar(255),
    statut             varchar(10)  NOT NULL DEFAULT 'ACTIF'
        CONSTRAINT account_statut CHECK (statut IN ('ACTIF', 'INACTIF')),
    echecs_consecutifs integer      NOT NULL DEFAULT 0 CHECK (echecs_consecutifs >= 0),
    bloque_jusqu_a     timestamptz,
    cree_le            timestamptz  NOT NULL DEFAULT now(),
    modifie_le         timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT account_telephone_avec_pin CHECK ((telephone IS NULL) = (pin_hash IS NULL)),
    CONSTRAINT account_login_avec_mot_de_passe CHECK ((login IS NULL) = (password_hash IS NULL)),
    CONSTRAINT account_au_moins_un_identifiant CHECK (telephone IS NOT NULL OR login IS NOT NULL)
);

-- Login insensible à la casse : « Admin » et « admin » désignent le même compte.
CREATE UNIQUE INDEX account_login_ci_idx ON iam.account (lower(login));
CREATE INDEX account_operateur_idx ON iam.account (operateur_id);

CREATE TABLE iam.account_profile (
    account_id   uuid        NOT NULL REFERENCES iam.account (id) ON DELETE CASCADE,
    -- RESTRICT : un profil attribué ne peut pas disparaître du référentiel sans revue.
    profile_code varchar(60) NOT NULL REFERENCES iam.profile (code) ON DELETE RESTRICT,
    PRIMARY KEY (account_id, profile_code)
);

CREATE TABLE iam.refresh_token (
    id          uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id  uuid         NOT NULL REFERENCES iam.account (id) ON DELETE CASCADE,
    -- Chaîne de rotation : tous les tokens issus d'une même connexion partagent la famille.
    famille     uuid         NOT NULL,
    empreinte   char(64)     NOT NULL UNIQUE,   -- SHA-256 hexadécimal du token
    appareil    varchar(120),
    emis_le     timestamptz  NOT NULL,
    expire_le   timestamptz  NOT NULL,
    revoque_le  timestamptz,
    -- Renseigné quand le token a été échangé par /auth/refresh : le représenter = vol probable.
    remplace_par uuid        REFERENCES iam.refresh_token (id) ON DELETE SET NULL
);

CREATE INDEX refresh_token_famille_idx ON iam.refresh_token (famille);
CREATE INDEX refresh_token_account_idx ON iam.refresh_token (account_id);

COMMENT ON COLUMN iam.refresh_token.empreinte IS 'SHA-256 du refresh token ; le token lui-même n''est jamais stocké.';
