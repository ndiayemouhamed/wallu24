-- Codes promo et parrainage (décisions du 02/12/2026).
--
-- Un code promo est un pourcentage, valable entre deux dates, qui réduit uniquement les frais
-- d'opération de Walloo24 (pas la prime de l'assureur). Une utilisation par client, nombre total
-- d'utilisations plafonnable, pas de cumul : un seul code par devis.
-- Le client ajoute un code à son compte ; il s'applique au prochain devis, et compte comme utilisé
-- quand ce devis est payé.

CREATE TABLE souscription.code_promo (
    code             varchar(30)  PRIMARY KEY CHECK (code ~ '^[A-Z0-9-]{3,30}$'),
    libelle          varchar(80)  NOT NULL,
    pourcentage      integer      NOT NULL CHECK (pourcentage BETWEEN 1 AND 100),
    debut            date         NOT NULL,
    fin              date         NOT NULL CHECK (fin >= debut),
    max_utilisations integer      CHECK (max_utilisations IS NULL OR max_utilisations >= 1),
    actif            boolean      NOT NULL DEFAULT true,
    -- PROMO : créé au back office ; PARRAINAGE : récompense d'un parrain, réservée à lui seul.
    origine          varchar(10)  NOT NULL CHECK (origine IN ('PROMO', 'PARRAINAGE')),
    beneficiaire_id  uuid,
    version          integer      NOT NULL DEFAULT 0,
    cree_le          timestamptz  NOT NULL,
    cree_par         uuid,
    CONSTRAINT code_promo_parrainage_beneficiaire CHECK ((origine = 'PARRAINAGE') = (beneficiaire_id IS NOT NULL))
);

-- Codes ajoutés par un client ; utilise_le / devis_id : payé avec ce code.
CREATE TABLE souscription.code_promo_client (
    code        varchar(30)  NOT NULL REFERENCES souscription.code_promo (code) ON DELETE CASCADE,
    client_id   uuid         NOT NULL,
    ajoute_le   timestamptz  NOT NULL,
    utilise_le  timestamptz,
    devis_id    uuid         REFERENCES souscription.devis (id) ON DELETE SET NULL,
    PRIMARY KEY (code, client_id)
);
CREATE INDEX code_promo_client_client_idx ON souscription.code_promo_client (client_id);

-- Réduction figée sur le devis.
ALTER TABLE souscription.devis
    ADD COLUMN remise_code    varchar(30),
    ADD COLUMN remise_pourcentage integer,
    ADD COLUMN remise_montant bigint NOT NULL DEFAULT 0 CHECK (remise_montant >= 0);
ALTER TABLE souscription.devis DROP CONSTRAINT devis_totaux;
ALTER TABLE souscription.devis ADD CONSTRAINT devis_totaux
    CHECK (prime_ttc = prime_nette + total_frais AND remise_montant <= frais_operation
           AND total_a_payer = prime_ttc + frais_operation - remise_montant);

-- Parrainage : un code par client (créé à la première demande), un parrain par filleul.
CREATE TABLE souscription.code_parrainage (
    client_id  uuid         PRIMARY KEY,
    code       varchar(30)  NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{4,30}$'),
    cree_le    timestamptz  NOT NULL
);

CREATE TABLE souscription.parrainage (
    filleul_id      uuid         PRIMARY KEY,
    parrain_id      uuid         NOT NULL CHECK (parrain_id <> filleul_id),
    cree_le         timestamptz  NOT NULL,
    recompense_code varchar(30)  REFERENCES souscription.code_promo (code) ON DELETE SET NULL,
    recompense_le   timestamptz
);
CREATE INDEX parrainage_parrain_idx ON souscription.parrainage (parrain_id, cree_le DESC);
