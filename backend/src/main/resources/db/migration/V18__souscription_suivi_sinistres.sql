-- Suivi des sinistres en back office : ENVOYEE (déclaré) → EN_COURS → CLOS, avec un message au client.
ALTER TABLE souscription.sinistre
    ADD CONSTRAINT sinistre_statut CHECK (statut IN ('ENVOYEE', 'EN_COURS', 'CLOS'));
-- Position du téléphone au moment de la déclaration (bouton « Ici »), facultative.
ALTER TABLE souscription.sinistre ADD COLUMN latitude double precision, ADD COLUMN longitude double precision;
CREATE INDEX sinistre_statut_date ON souscription.sinistre (statut, declare_le DESC);

CREATE TABLE souscription.sinistre_suivi (
    id            uuid          PRIMARY KEY,
    sinistre_id   uuid          NOT NULL REFERENCES souscription.sinistre (id),
    statut        varchar(20)   NOT NULL CHECK (statut IN ('EN_COURS', 'CLOS')),
    message       varchar(500),
    auteur_id     uuid          NOT NULL,                -- compte iam du back office
    auteur        varchar(120)  NOT NULL,                -- nom affiché, figé au moment du suivi
    cree_le       timestamptz   NOT NULL
);
CREATE INDEX sinistre_suivi_sinistre ON souscription.sinistre_suivi (sinistre_id, cree_le);
