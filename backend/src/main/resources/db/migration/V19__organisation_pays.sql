-- Pays proposés à la création des opérateurs et des réseaux (onglet « Pays » du back office).
-- Seul un pays actif apparaît dans la liste déroulante ; le Sénégal est actif par défaut.
-- Pas de clé étrangère depuis operateur / reseau : désactiver un pays ne touche pas
-- aux opérateurs et réseaux déjà créés.
CREATE TABLE organisation.pays (
    code       char(2)      PRIMARY KEY CHECK (code ~ '^[A-Z]{2}$'),
    libelle    varchar(60)  NOT NULL UNIQUE,
    actif      boolean      NOT NULL DEFAULT false,
    modifie_le timestamptz  NOT NULL DEFAULT now()
);

-- CEDEAO, Mauritanie, CEMAC, RD Congo et Maroc (ISO 3166-1 alpha-2).
INSERT INTO organisation.pays (code, libelle, actif) VALUES
    ('SN', 'Sénégal', true),
    ('BJ', 'Bénin', false),
    ('BF', 'Burkina Faso', false),
    ('CV', 'Cap-Vert', false),
    ('CI', 'Côte d''Ivoire', false),
    ('GM', 'Gambie', false),
    ('GH', 'Ghana', false),
    ('GN', 'Guinée', false),
    ('GW', 'Guinée-Bissau', false),
    ('LR', 'Liberia', false),
    ('ML', 'Mali', false),
    ('NE', 'Niger', false),
    ('NG', 'Nigeria', false),
    ('SL', 'Sierra Leone', false),
    ('TG', 'Togo', false),
    ('MR', 'Mauritanie', false),
    ('CM', 'Cameroun', false),
    ('CF', 'Centrafrique', false),
    ('CG', 'Congo', false),
    ('CD', 'RD Congo', false),
    ('GA', 'Gabon', false),
    ('GQ', 'Guinée équatoriale', false),
    ('TD', 'Tchad', false),
    ('MA', 'Maroc', false);
