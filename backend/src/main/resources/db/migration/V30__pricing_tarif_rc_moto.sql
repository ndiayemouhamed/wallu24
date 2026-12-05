-- Assurance moto (catégorie 5, décisions du 05/12/2026) : la RC des motos, scooters et triporteurs
-- se tarife par engin et tranche de cylindrée, comme chez Assuraf, et non par puissance fiscale.
--
-- pricing.tarif_rc_moto est lue par le moteur. Elle est chargée au premier démarrage depuis
-- docs/tarification/tarif_moto_rc_*.json (SynchronisationBaremesMoto), puis gérée comme le barème
-- Auto : par les versions de tarif du back office (colonne rc_moto), recopiées à la publication.

CREATE TABLE pricing.tarif_rc_moto (
    compagnie     varchar(20) NOT NULL,
    engin         varchar(12) NOT NULL CHECK (engin IN ('MOTO', 'TRIPORTEUR')),
    cylindree_min integer     NOT NULL CHECK (cylindree_min >= 1),
    cylindree_max integer     CHECK (cylindree_max >= cylindree_min),       -- NULL = sans limite
    montant_fcfa  integer     NOT NULL CHECK (montant_fcfa > 0),
    source        varchar(60) NOT NULL,
    PRIMARY KEY (compagnie, engin, cylindree_min)
);

-- Barème moto d'une version de tarif : [{ "engin", "de", "a" (null = sans limite), "montant" }].
ALTER TABLE pricing.version_tarif ADD COLUMN rc_moto jsonb NOT NULL DEFAULT '[]';

-- Données de démonstration de docs/catalogue/ : ce dossier n'est chargé qu'au premier démarrage.
-- Sur une base déjà chargée, on ajoute ici ce que la moto apporte : la garantie « Individuelle
-- accident » et l'offre moto (catégorie 5) d'AXA, NSIA et Allianz. Sur une base neuve, rien n'est
-- fait : les fichiers suffisent.

INSERT INTO catalogue.garantie (code, source_id, branche_id, libelle, description, actif, obligatoire)
SELECT 'IA', 13, 1, 'Individuelle accident',
       'Pour indemniser le conducteur du véhicule assuré, ou ses proches, s''il est blessé ou décède lors d''un accident, même s''il en est responsable.',
       true, false
WHERE EXISTS (SELECT 1 FROM catalogue.referentiel WHERE nom = 'catalogue')
ON CONFLICT DO NOTHING;

INSERT INTO catalogue.produit_sous_branche (code, compagnie_code, categorie, libelle, description, slogan, actif)
SELECT c.code || '-CAT5', c.code, 'CAT5', l, 'Données de démonstration (barème moto fictif)', '', true
FROM (VALUES ('AXA', 'Moto Axa'), ('NSIA', 'Moto NSIA'), ('ALLIANZ', 'Moto Allianz')) AS p (code, l)
JOIN catalogue.compagnie c USING (code)
WHERE EXISTS (SELECT 1 FROM catalogue.referentiel WHERE nom = 'catalogue')
ON CONFLICT DO NOTHING;

INSERT INTO catalogue.compagnie_garantie (code, compagnie_code, garantie_code, libelle, description, slogan, actif)
SELECT c.code || '-IA', c.code, 'IA', '', 'Données de démonstration (moto)', '', true
FROM catalogue.compagnie c
WHERE c.code IN ('AXA', 'NSIA', 'ALLIANZ')
  AND EXISTS (SELECT 1 FROM catalogue.garantie WHERE code = 'IA')
ON CONFLICT DO NOTHING;
