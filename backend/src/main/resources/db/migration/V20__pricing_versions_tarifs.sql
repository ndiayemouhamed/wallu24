-- Tarifs versionnés par compagnie (lot « Back office complet », BO-T3 à BO-T5).
--
-- Une version porte tout le tarif d'une compagnie : barème RC (plages de puissance), règles des
-- autres garanties (format de docs/tarification/regles_garanties.json) et taxes et frais.
-- Cycle : BROUILLON → PUBLIEE → ARCHIVEE. La publication recopie le barème et les frais dans
-- pricing.tarif_rc et pricing.frais_compagnie, lus par le moteur ; les règles sont lues dans la
-- version publiée. Une seule version publiée et un seul brouillon par compagnie.
-- La simulation de contrôle est gardée avec l'empreinte du contenu contrôlé : toute modification
-- du brouillon l'invalide.

CREATE TABLE pricing.version_tarif (
    id                 uuid         PRIMARY KEY,
    compagnie          varchar(20)  NOT NULL,
    numero             integer      NOT NULL CHECK (numero >= 1),
    statut             varchar(10)  NOT NULL CHECK (statut IN ('BROUILLON', 'PUBLIEE', 'ARCHIVEE')),
    commentaire        varchar(500),
    rc                 jsonb        NOT NULL,
    regles             jsonb        NOT NULL,
    frais              jsonb        NOT NULL,
    controle           jsonb,
    controle_empreinte char(64),
    differences        jsonb,
    cree_par           uuid,
    cree_le            timestamptz  NOT NULL,
    modifie_le         timestamptz  NOT NULL,
    publie_par         uuid,
    publie_le          timestamptz,
    version            integer      NOT NULL DEFAULT 0,
    UNIQUE (compagnie, numero)
);

CREATE UNIQUE INDEX version_tarif_un_brouillon ON pricing.version_tarif (compagnie) WHERE statut = 'BROUILLON';
CREATE UNIQUE INDEX version_tarif_une_publiee ON pricing.version_tarif (compagnie) WHERE statut = 'PUBLIEE';
