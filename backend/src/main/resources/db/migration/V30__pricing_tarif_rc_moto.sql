-- Assurance moto (catégorie 5, décision du 05/12/2026) : la RC des motos, scooters et triporteurs
-- se tarife par tranche de cylindrée, comme chez Assuraf, et non par puissance fiscale.
--
-- Barèmes lus au démarrage dans docs/tarification/tarif_moto_rc_*.json (SynchronisationBaremesMoto),
-- rechargés quand leur contenu change : ils ne se gèrent pas encore dans le back office.

CREATE TABLE pricing.tarif_rc_moto (
    compagnie     varchar(20) NOT NULL,
    engin         varchar(12) NOT NULL CHECK (engin IN ('MOTO', 'TRIPORTEUR')),
    cylindree_min integer     NOT NULL CHECK (cylindree_min >= 1),
    cylindree_max integer     CHECK (cylindree_max >= cylindree_min),       -- NULL = sans limite
    montant_fcfa  integer     NOT NULL CHECK (montant_fcfa > 0),
    source        varchar(60) NOT NULL,
    PRIMARY KEY (compagnie, engin, cylindree_min)
);

-- Données de démonstration de docs/catalogue/ et docs/tarification/frais_compagnies.json : ces
-- fichiers ne sont chargés qu'au premier démarrage. Sur une base déjà chargée, on ajoute ici ce
-- que le parcours moto apporte (garantie « Individuelle accident », deux compagnies FICTIVES
-- avec leur offre moto et leurs frais). Sur une base neuve, rien n'est fait : les fichiers suffisent.

INSERT INTO catalogue.garantie (code, source_id, branche_id, libelle, description, actif, obligatoire)
SELECT 'IA', 13, 1, 'Individuelle accident',
       'Pour indemniser le conducteur du véhicule assuré, ou ses proches, s''il est blessé ou décède lors d''un accident, même s''il en est responsable.',
       true, false
WHERE EXISTS (SELECT 1 FROM catalogue.referentiel WHERE nom = 'catalogue')
ON CONFLICT DO NOTHING;

INSERT INTO catalogue.compagnie (code, source_id, nom, adresse, contact_nom, telephone, email, registre_commerce)
SELECT c.code, c.source_id, c.nom, 'Compagnie fictive (démonstration moto)', 'Démo', c.telephone, c.email, c.rc
FROM (VALUES ('TERANGA', 4, 'Téranga Assurances', '+221330000001', 'demo-teranga@walloo24.tech', 'FICTIF-0001'),
             ('BAOBAB', 5, 'Baobab Assurances', '+221330000002', 'demo-baobab@walloo24.tech', 'FICTIF-0002'))
     AS c (code, source_id, nom, telephone, email, rc)
WHERE EXISTS (SELECT 1 FROM catalogue.referentiel WHERE nom = 'catalogue')
ON CONFLICT DO NOTHING;

INSERT INTO catalogue.produit_branche (code, compagnie_code, branche_id, libelle, description, slogan, actif)
SELECT c || '-AUTO', c, 1, l, 'Compagnie fictive : tarifs moto d''exemple, à remplacer par ceux d''un assureur partenaire', '', true
FROM (VALUES ('TERANGA', 'Moto Téranga'), ('BAOBAB', 'Moto Baobab')) AS p (c, l)
WHERE EXISTS (SELECT 1 FROM catalogue.referentiel WHERE nom = 'catalogue')
ON CONFLICT DO NOTHING;

INSERT INTO catalogue.produit_sous_branche (code, compagnie_code, categorie, libelle, description, slogan, actif)
SELECT c || '-CAT5', c, 'CAT5', l, 'Compagnie fictive (démonstration)', '', true
FROM (VALUES ('TERANGA', 'Moto Téranga'), ('BAOBAB', 'Moto Baobab')) AS p (c, l)
WHERE EXISTS (SELECT 1 FROM catalogue.referentiel WHERE nom = 'catalogue')
ON CONFLICT DO NOTHING;

INSERT INTO catalogue.compagnie_garantie (code, compagnie_code, garantie_code, libelle, description, slogan, actif)
SELECT c || '-' || g, c, g, '', 'Compagnie fictive (démonstration moto)', '', true
FROM (VALUES ('TERANGA'), ('BAOBAB')) AS cs (c)
CROSS JOIN (VALUES ('RC'), ('PJ'), ('IA'), ('VOL'), ('INC')) AS gs (g)
WHERE EXISTS (SELECT 1 FROM catalogue.referentiel WHERE nom = 'catalogue')
ON CONFLICT DO NOTHING;

INSERT INTO pricing.frais_compagnie (compagnie, ordre, code, libelle, type, taux_pourcent, base, montant)
SELECT f.compagnie, f.ordre, f.code, f.libelle, f.type, f.taux, f.base, f.montant
FROM (VALUES ('TERANGA', 1, 'COUT_ACTE', 'Coût d''acte', 'MONTANT', NULL::numeric, NULL, 1000),
             ('TERANGA', 2, 'TAXE_ENREGISTREMENT', 'Taxes d''enregistrement', 'TAUX', 10::numeric, 'CUMUL', NULL),
             ('TERANGA', 3, 'FGA', 'Fonds de garantie automobile', 'TAUX', 2.5::numeric, 'RC', NULL),
             ('BAOBAB', 1, 'COUT_ACTE', 'Coût d''acte', 'MONTANT', NULL::numeric, NULL, 1500),
             ('BAOBAB', 2, 'TAXE_ENREGISTREMENT', 'Taxes d''enregistrement', 'TAUX', 10::numeric, 'CUMUL', NULL),
             ('BAOBAB', 3, 'FGA', 'Fonds de garantie automobile', 'TAUX', 2.5::numeric, 'RC', NULL))
     AS f (compagnie, ordre, code, libelle, type, taux, base, montant)
WHERE EXISTS (SELECT 1 FROM pricing.referentiel WHERE nom = 'frais')
ON CONFLICT DO NOTHING;
