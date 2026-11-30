-- Référentiel des droits (PLAN T4) : permissions, rôles, profils et leurs liens.
--
-- Contenu en lecture seule pour le métier (R1) : il est synchronisé au démarrage depuis
-- docs/rbac/ (embarqué dans le jar), corrections R2, R5 à R9 et R13 appliquées.
-- Les codes sont les identifiants fonctionnels : ils servent de clé primaire.

CREATE TABLE iam.permission (
    code    varchar(10)  PRIMARY KEY
        CONSTRAINT permission_code_format CHECK (code ~ '^[0-9]{2}[a-z0-9]*$'),
    libelle varchar(300) NOT NULL
);

CREATE TABLE iam.role (
    code      varchar(60)  PRIMARY KEY
        CONSTRAINT role_code_format CHECK (code ~ '^[A-Z][A-Z0-9_]*$'),
    libelle   varchar(200) NOT NULL,
    categorie varchar(60)  NOT NULL,
    verrouille boolean     NOT NULL
);

CREATE TABLE iam.role_permission (
    role_code       varchar(60) NOT NULL REFERENCES iam.role (code) ON DELETE CASCADE,
    permission_code varchar(10) NOT NULL REFERENCES iam.permission (code) ON DELETE CASCADE,
    PRIMARY KEY (role_code, permission_code)
);

CREATE INDEX role_permission_permission_idx ON iam.role_permission (permission_code);

CREATE TABLE iam.profile (
    code    varchar(60)  PRIMARY KEY
        CONSTRAINT profile_code_format CHECK (code ~ '^[A-Z][A-Z0-9_]*$'),
    libelle varchar(200) NOT NULL
);

CREATE TABLE iam.profile_role (
    profile_code varchar(60) NOT NULL REFERENCES iam.profile (code) ON DELETE CASCADE,
    role_code    varchar(60) NOT NULL REFERENCES iam.role (code) ON DELETE CASCADE,
    PRIMARY KEY (profile_code, role_code)
);

CREATE INDEX profile_role_role_idx ON iam.profile_role (role_code);

COMMENT ON TABLE iam.permission IS 'Référentiel docs/rbac/permissions.json, synchronisé au démarrage.';
COMMENT ON TABLE iam.role       IS 'Référentiel docs/rbac/roles.json, synchronisé au démarrage.';
COMMENT ON TABLE iam.profile    IS 'Référentiel docs/rbac/profiles.json, synchronisé au démarrage.';
