-- Déclaration de sinistre (fiche simplifiée, maquettes V3 « Sinistres ») : l'assuré, le véhicule, le
-- contrat et l'assureur viennent du contrat ; le client ne saisit que ce que l'application ignore.
-- Numéro SIN-AAAA-NNNNNN : compteur unique, l'année est celle de la déclaration.
CREATE SEQUENCE souscription.sinistre_numero;

CREATE TABLE souscription.sinistre (
    id                    uuid          PRIMARY KEY,
    numero                varchar(30)   NOT NULL UNIQUE,
    contrat_id            uuid          NOT NULL REFERENCES souscription.contrat (id),
    client_id             uuid          NOT NULL,                -- compte iam (profil CLIENT)
    type                  varchar(20)   NOT NULL,                -- ACCIDENT, VOL, BRIS_DE_GLACE, INCENDIE, VANDALISME, AUTRE
    date_sinistre         date          NOT NULL,
    heure_sinistre        varchar(5)    NOT NULL,                -- HH:MM, heure de Dakar
    lieu                  varchar(200)  NOT NULL,
    conducteur            jsonb,                                 -- null : l'assuré conduisait
    tiers                 jsonb,                                 -- null : pas d'autre véhicule
    blesses               boolean       NOT NULL,
    constat               varchar(20)   NOT NULL,                -- AMIABLE, POLICE, GENDARMERIE, AUCUN
    temoins               jsonb         NOT NULL DEFAULT '[]',
    zones                 jsonb         NOT NULL DEFAULT '[]',
    circonstances         varchar(1000),
    statut                varchar(20)   NOT NULL,                -- ENVOYEE (suivi par l'assureur : lot suivant)
    declare_le            timestamptz   NOT NULL
);
CREATE INDEX sinistre_client ON souscription.sinistre (client_id, declare_le DESC);

-- Photos du sinistre (remplacent le croquis de la fiche papier) : JPEG ou PNG, 6 au plus.
CREATE TABLE souscription.sinistre_photo (
    id            uuid          PRIMARY KEY,
    sinistre_id   uuid          NOT NULL REFERENCES souscription.sinistre (id),
    cle_stockage  varchar(200)  NOT NULL,
    type_contenu  varchar(50)   NOT NULL,
    taille        integer       NOT NULL,
    depose_le     timestamptz   NOT NULL
);
CREATE INDEX sinistre_photo_sinistre ON souscription.sinistre_photo (sinistre_id);
