-- Inscription des clients depuis le mobile (lot 2) : identité, vérification du téléphone par un
-- code SMS, puis choix du code secret (questions-ouvertes I1 à I4).

-- Identité d'un compte client (profil CLIENT), saisie à l'inscription.
CREATE TABLE iam.client (
    account_id uuid         PRIMARY KEY REFERENCES iam.account (id) ON DELETE CASCADE,
    type       varchar(13)  NOT NULL CHECK (type IN ('PARTICULIER', 'PROFESSIONNEL')),
    civilite   varchar(8)   NOT NULL CHECK (civilite IN ('MONSIEUR', 'MADAME')),
    nom        varchar(80)  NOT NULL CHECK (length(trim(nom)) > 0),
    prenom     varchar(80)  NOT NULL CHECK (length(trim(prenom)) > 0),
    email      varchar(254),
    cree_le    timestamptz  NOT NULL DEFAULT now()
);

-- Inscription en cours. Le code SMS n'est jamais stocké en clair : seule son empreinte SHA-256
-- (salée par l'identifiant de l'inscription) est conservée.
CREATE TABLE iam.inscription (
    id               uuid         PRIMARY KEY,
    telephone        varchar(16)  NOT NULL CHECK (telephone ~ '^\+[1-9][0-9]{7,14}$'),
    type             varchar(13)  NOT NULL CHECK (type IN ('PARTICULIER', 'PROFESSIONNEL')),
    civilite         varchar(8)   NOT NULL CHECK (civilite IN ('MONSIEUR', 'MADAME')),
    nom              varchar(80)  NOT NULL,
    prenom           varchar(80)  NOT NULL,
    email            varchar(254),
    adresse_ip       varchar(64),
    code_empreinte   char(64)     NOT NULL,
    code_expire_le   timestamptz  NOT NULL,
    essais_restants  integer      NOT NULL CHECK (essais_restants >= 0),
    renvois_restants integer      NOT NULL CHECK (renvois_restants >= 0),
    dernier_envoi_le timestamptz  NOT NULL,
    verifiee_le      timestamptz,
    finalisee_le     timestamptz,
    account_id       uuid         REFERENCES iam.account (id) ON DELETE SET NULL,
    cree_le          timestamptz  NOT NULL
);

-- Limites d'envoi : par numéro et par adresse sur la dernière heure.
CREATE INDEX inscription_telephone_idx ON iam.inscription (telephone, cree_le);
CREATE INDEX inscription_ip_idx ON iam.inscription (adresse_ip, cree_le);
