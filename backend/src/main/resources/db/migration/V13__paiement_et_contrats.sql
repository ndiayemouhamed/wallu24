-- Paiement (L2-T4) et activation des contrats (L2-T6).

-- Numéro de contrat W24-AUTO-AAAA-NNNNNN : compteur unique, l'année est celle de la création.
CREATE SEQUENCE souscription.contrat_numero;

CREATE SCHEMA IF NOT EXISTS paiement;
GRANT USAGE ON SCHEMA paiement TO ${app_role};
ALTER DEFAULT PRIVILEGES IN SCHEMA paiement GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${app_role};
ALTER DEFAULT PRIVILEGES IN SCHEMA paiement GRANT USAGE, SELECT ON SEQUENCES TO ${app_role};

-- Un paiement d'un devis. Statuts : EN_ATTENTE_CONFIRMATION → CONFIRME | ECHOUE ; CONFIRME → REMBOURSE
-- (second paiement d'un devis déjà payé, P7). EXPIRE est calculé : en attente au-delà de expire_le.
CREATE TABLE paiement.paiement (
    id               uuid         PRIMARY KEY,
    devis_id         uuid         NOT NULL,
    contrat_id       uuid         NOT NULL,
    client_id        uuid         NOT NULL,
    cle_idempotence  varchar(64)  NOT NULL,
    moyen            varchar(15)  NOT NULL CHECK (moyen IN ('WAVE', 'ORANGE_MONEY', 'FREE_MONEY', 'CARTE')),
    telephone        varchar(16),
    montant          bigint       NOT NULL CHECK (montant >= 0),
    statut           varchar(25)  NOT NULL CHECK (statut IN ('EN_ATTENTE_CONFIRMATION', 'CONFIRME', 'ECHOUE', 'REMBOURSE')),
    simulateur       boolean      NOT NULL,
    reference        varchar(100) UNIQUE,                 -- référence du prestataire, fixée par la notification
    url_paiement     varchar(500),
    cree_le          timestamptz  NOT NULL,
    expire_le        timestamptz  NOT NULL,
    confirme_le      timestamptz,
    UNIQUE (client_id, cle_idempotence)
);
CREATE INDEX paiement_devis_idx ON paiement.paiement (devis_id);

-- Notifications reçues des prestataires, telles quelles (contrôle et rapprochement).
CREATE TABLE paiement.notification (
    id          bigserial    PRIMARY KEY,
    prestataire varchar(15)  NOT NULL,
    reference   varchar(100) NOT NULL,
    paiement_id uuid,
    corps       text         NOT NULL,
    traitee     boolean      NOT NULL,
    recue_le    timestamptz  NOT NULL
);
CREATE INDEX notification_reference_idx ON paiement.notification (reference);
