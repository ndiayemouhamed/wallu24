-- Opérateurs et réseaux (PLAN T6). Champs de Validation-attributs.xlsx, décisions O1 à O8.
--
-- Unicité des emails et sites web insensible à la casse. Toute modification passe par le
-- verrou optimiste (colonne version). Le logo est un objet du stockage S3 (O7) : la table ne
-- garde que sa clé et son type.

-- Recherche « insensible à la casse et aux accents » (contrat, paramètre q).
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Numéro des codes opérateur (SN-WALLOO-0001, O1).
CREATE SEQUENCE organisation.operateur_numero_seq MINVALUE 1 MAXVALUE 9999;

CREATE TABLE organisation.operateur (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    code              varchar(40)  NOT NULL UNIQUE
        CONSTRAINT operateur_code_format CHECK (code ~ '^[A-Z]{2}-[A-Z0-9]{1,30}-[0-9]{4}$'),
    nom               varchar(100) NOT NULL,
    adresse           varchar(200) NOT NULL,
    ville             varchar(100) NOT NULL,
    pays              char(2)      NOT NULL CHECK (pays ~ '^[A-Z]{2}$'),
    telephone         varchar(16)  NOT NULL,
    email             varchar(254) NOT NULL,
    contact_nom       varchar(100) NOT NULL,
    contact_prenom    varchar(100) NOT NULL,               -- O8
    contact_telephone varchar(16)  NOT NULL,
    contact_email     varchar(254) NOT NULL,
    ninea             varchar(30)  NOT NULL UNIQUE,
    registre_commerce varchar(50)  NOT NULL UNIQUE,
    site_web          varchar(200),                        -- O5
    statut            varchar(10)  NOT NULL DEFAULT 'ACTIF' CHECK (statut IN ('ACTIF', 'INACTIF')),
    logo_cle          varchar(200),
    logo_type         varchar(40),
    version           integer      NOT NULL DEFAULT 0,
    cree_le           timestamptz  NOT NULL,
    modifie_le        timestamptz  NOT NULL,
    CONSTRAINT operateur_logo_complet CHECK ((logo_cle IS NULL) = (logo_type IS NULL))
);

CREATE UNIQUE INDEX operateur_email_uidx    ON organisation.operateur (lower(email));
CREATE UNIQUE INDEX operateur_site_web_uidx ON organisation.operateur (lower(site_web)) WHERE site_web IS NOT NULL;

CREATE TABLE organisation.reseau (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    operateur_id      uuid         NOT NULL REFERENCES organisation.operateur (id),
    code              varchar(30)  NOT NULL UNIQUE                       -- O6
        CONSTRAINT reseau_code_format CHECK (code ~ '^[A-Z0-9][A-Z0-9-]{1,29}$'),
    nom               varchar(100) NOT NULL,
    adresse           varchar(200) NOT NULL,
    ville             varchar(100) NOT NULL,
    pays              char(2)      NOT NULL CHECK (pays ~ '^[A-Z]{2}$'),
    telephone         varchar(16)  NOT NULL,
    email             varchar(254) NOT NULL,
    site_web          varchar(200),
    ninea             varchar(30),                                       -- O2
    registre_commerce varchar(50),                                       -- O2
    taux_remuneration numeric(5, 2) NOT NULL CHECK (taux_remuneration BETWEEN 0 AND 100),   -- O3
    statut            varchar(10)  NOT NULL DEFAULT 'ACTIF' CHECK (statut IN ('ACTIF', 'INACTIF')),
    logo_cle          varchar(200),
    logo_type         varchar(40),
    version           integer      NOT NULL DEFAULT 0,
    cree_le           timestamptz  NOT NULL,
    modifie_le        timestamptz  NOT NULL,
    CONSTRAINT reseau_logo_complet CHECK ((logo_cle IS NULL) = (logo_type IS NULL))
);

CREATE UNIQUE INDEX reseau_email_uidx ON organisation.reseau (lower(email));
CREATE INDEX reseau_operateur_idx     ON organisation.reseau (operateur_id);
