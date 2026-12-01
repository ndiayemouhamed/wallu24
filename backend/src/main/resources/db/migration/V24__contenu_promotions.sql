-- Contenus de l'application gérés dans le back office (BO-T11) : promotions de l'accueil.
-- Une promotion s'affiche du jour de début au jour de fin inclus (fuseau Africa/Dakar), si active.
CREATE SCHEMA IF NOT EXISTS contenu;
GRANT USAGE ON SCHEMA contenu TO ${app_role};
ALTER DEFAULT PRIVILEGES IN SCHEMA contenu GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${app_role};
ALTER DEFAULT PRIVILEGES IN SCHEMA contenu GRANT USAGE, SELECT ON SEQUENCES TO ${app_role};

CREATE TABLE contenu.promotion (
    id             uuid          PRIMARY KEY,
    titre          varchar(80)   NOT NULL CHECK (length(trim(titre)) >= 2),
    texte          varchar(200),
    compagnie_code varchar(20),
    lien           varchar(20)   CHECK (lien IN ('SIMULATION', 'AUCUN')),
    debut          date          NOT NULL,
    fin            date          NOT NULL,
    ordre          integer       NOT NULL DEFAULT 1 CHECK (ordre >= 1),
    actif          boolean       NOT NULL DEFAULT true,
    image_cle      varchar(200),
    image_type     varchar(50),
    version        integer       NOT NULL DEFAULT 0,
    cree_le        timestamptz   NOT NULL,
    modifie_le     timestamptz   NOT NULL,
    CONSTRAINT promotion_periode CHECK (fin >= debut)
);

CREATE INDEX promotion_periode_idx ON contenu.promotion (debut, fin) WHERE actif;
