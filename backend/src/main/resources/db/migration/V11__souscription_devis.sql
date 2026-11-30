-- Module souscription (lot 2) : devis figés 30 minutes (P6) et contrats (P5).
-- Flyway ne crée les schémas de spring.flyway.schemas que sur une base neuve : on le crée ici pour
-- les bases existantes. Le rôle applicatif y reçoit les mêmes droits que dans les autres schémas (V1).

CREATE SCHEMA IF NOT EXISTS souscription;
GRANT USAGE ON SCHEMA souscription TO ${app_role};
ALTER DEFAULT PRIVILEGES IN SCHEMA souscription GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${app_role};
ALTER DEFAULT PRIVILEGES IN SCHEMA souscription GRANT USAGE, SELECT ON SEQUENCES TO ${app_role};

-- Devis : l'offre recalculée par le serveur et figée, avec les frais d'opération (P1).
-- Montants en FCFA. vehicule, lignes et frais gardent ce que le client a vu (JSON).
CREATE TABLE souscription.devis (
    id                    uuid          PRIMARY KEY,
    client_id             uuid          NOT NULL,          -- compte iam (profil CLIENT)
    compagnie_code        varchar(20)   NOT NULL,
    compagnie_nom         varchar(150)  NOT NULL,
    vehicule              jsonb         NOT NULL,
    immatriculation_cle   varchar(30)   NOT NULL,          -- majuscules, sans espaces ni tirets (P5)
    lignes                jsonb         NOT NULL,
    frais                 jsonb         NOT NULL,
    duree_mois            integer       NOT NULL CHECK (duree_mois BETWEEN 1 AND 12),
    date_debut            date          NOT NULL,
    date_fin              date          NOT NULL CHECK (date_fin >= date_debut),
    prime_nette           bigint        NOT NULL CHECK (prime_nette >= 0),
    total_frais           bigint        NOT NULL CHECK (total_frais >= 0),
    prime_ttc             bigint        NOT NULL CHECK (prime_ttc >= 0),
    taux_frais_operation  numeric(5, 2) NOT NULL CHECK (taux_frais_operation BETWEEN 0 AND 100),
    frais_operation       bigint        NOT NULL CHECK (frais_operation >= 0),
    total_a_payer         bigint        NOT NULL CHECK (total_a_payer >= 0),
    reseau_id             uuid,                            -- vente rattachée par un code vendeur (P22, P26)
    reseau_code           varchar(30),
    reseau_nom            varchar(100),
    operateur_id          uuid,
    valide_jusqua         timestamptz   NOT NULL,
    contrat_id            uuid,
    cree_le               timestamptz   NOT NULL,
    CONSTRAINT devis_totaux CHECK (prime_ttc = prime_nette + total_frais AND total_a_payer = prime_ttc + frais_operation)
);
CREATE INDEX devis_client_idx ON souscription.devis (client_id, cree_le DESC);

-- Contrats : créés au paiement (L2-T4, L2-T6). Ici, seulement ce que le contrôle de double
-- assurance lit (P5) : immatriculation, période et statut.
CREATE TABLE souscription.contrat (
    id                  uuid          PRIMARY KEY,
    numero              varchar(30)   NOT NULL UNIQUE,     -- W24-AUTO-AAAA-NNNNNN
    devis_id            uuid          NOT NULL UNIQUE REFERENCES souscription.devis (id),
    client_id           uuid          NOT NULL,
    immatriculation_cle varchar(30)   NOT NULL,
    date_debut          date          NOT NULL,
    date_fin            date          NOT NULL CHECK (date_fin >= date_debut),
    statut              varchar(20)   NOT NULL CHECK (statut IN ('EN_ATTENTE_PAIEMENT', 'ACTIF', 'EXPIRE', 'ANNULE')),
    cree_le             timestamptz   NOT NULL
);
CREATE INDEX contrat_immatriculation_idx ON souscription.contrat (immatriculation_cle, date_debut, date_fin);
