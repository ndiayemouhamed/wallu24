-- Catalogue administrable (lot « Back office complet », BO-T2).
--
-- La base devient la source du catalogue : docs/catalogue/ ne sert plus qu'au premier chargement
-- (SynchronisationCatalogue). Les compagnies créées dans le back office n'ont pas d'identifiant
-- source ; un verrou optimiste (version) protège les modifications concurrentes.

ALTER TABLE catalogue.compagnie
    ALTER COLUMN source_id DROP NOT NULL,
    ADD COLUMN logo_cle   varchar(200),
    ADD COLUMN logo_type  varchar(50),
    ADD COLUMN version    integer     NOT NULL DEFAULT 0,
    ADD COLUMN modifie_le timestamptz;

ALTER TABLE catalogue.produit_branche
    ADD COLUMN version    integer     NOT NULL DEFAULT 0,
    ADD COLUMN modifie_le timestamptz,
    ADD CONSTRAINT produit_branche_unique UNIQUE (compagnie_code, branche_id);

ALTER TABLE catalogue.branche     ADD COLUMN version integer NOT NULL DEFAULT 0;
ALTER TABLE catalogue.sous_branche ADD COLUMN version integer NOT NULL DEFAULT 0;
ALTER TABLE catalogue.garantie    ADD COLUMN version integer NOT NULL DEFAULT 0;

-- Une compagnie ne propose une catégorie qu'une fois.
CREATE UNIQUE INDEX produit_sous_branche_unique ON catalogue.produit_sous_branche (compagnie_code, categorie);
