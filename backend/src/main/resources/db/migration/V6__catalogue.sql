-- Catalogue (PLAN T7) : référentiel générique (branches, sous-branches = catégories, garanties)
-- et offre des compagnies (produits de branche et de sous-branche, garanties accordées).
--
-- Contenu en lecture seule, rechargé au démarrage depuis docs/catalogue/ (embarqué dans le jar)
-- quand il change (empreinte dans catalogue.referentiel). Aucune autre table ne pointe ici.

CREATE TABLE catalogue.referentiel (
    nom        varchar(40) PRIMARY KEY,
    empreinte  char(64)    NOT NULL,
    charge_le  timestamptz NOT NULL
);

CREATE TABLE catalogue.compagnie (
    code              varchar(20)  PRIMARY KEY,           -- C6 : déduit du nom (AXA, NSIA…)
    source_id         integer      NOT NULL UNIQUE,
    nom               varchar(100) NOT NULL,
    adresse           varchar(200),
    contact_nom       varchar(100),
    telephone         varchar(20),
    email             varchar(254),
    registre_commerce varchar(50),
    actif             boolean      NOT NULL DEFAULT true
);

CREATE TABLE catalogue.branche (
    id          integer      PRIMARY KEY,
    code        integer      NOT NULL UNIQUE,
    type        varchar(20)  NOT NULL UNIQUE,              -- AUTO, SANTE, HABITAT, VOYAGE
    libelle     varchar(100) NOT NULL,
    description varchar(500),
    slogan      varchar(200),
    actif       boolean      NOT NULL
);

CREATE TABLE catalogue.sous_branche (
    id          integer      PRIMARY KEY,
    code        integer      NOT NULL UNIQUE,
    categorie   varchar(10)  NOT NULL UNIQUE,              -- CAT1 à CAT5
    branche_id  integer      NOT NULL REFERENCES catalogue.branche (id),
    libelle     varchar(200) NOT NULL,
    description varchar(500),
    slogan      varchar(200),
    actif       boolean      NOT NULL
);

CREATE TABLE catalogue.garantie (
    code        varchar(10)  PRIMARY KEY,                  -- RC, VOL, INC, BDG, ASR, PJ…
    source_id   integer      NOT NULL UNIQUE,
    branche_id  integer      NOT NULL REFERENCES catalogue.branche (id),
    libelle     varchar(100) NOT NULL,
    description varchar(1000),
    actif       boolean      NOT NULL,
    obligatoire boolean      NOT NULL                       -- RC en Auto (S5)
);

-- Offre d'une compagnie sur une branche (branches.json) : un « produit » au sens de C3.
CREATE TABLE catalogue.produit_branche (
    code           varchar(40)  PRIMARY KEY,
    compagnie_code varchar(20)  NOT NULL REFERENCES catalogue.compagnie (code),
    branche_id     integer      NOT NULL REFERENCES catalogue.branche (id),
    libelle        varchar(200),
    description    varchar(500),
    slogan         varchar(200),
    actif          boolean      NOT NULL
);

CREATE TABLE catalogue.produit_sous_branche (
    code           varchar(40)  PRIMARY KEY,
    compagnie_code varchar(20)  NOT NULL REFERENCES catalogue.compagnie (code),
    categorie      varchar(10)  NOT NULL REFERENCES catalogue.sous_branche (categorie),   -- C7
    libelle        varchar(200),
    description    varchar(500),
    slogan         varchar(200),
    actif          boolean      NOT NULL
);

-- Garanties accordées par une compagnie (garanties.json) : absente ou inactive = NON_ACCORDEE (T10).
CREATE TABLE catalogue.compagnie_garantie (
    code           varchar(40)  PRIMARY KEY,
    compagnie_code varchar(20)  NOT NULL REFERENCES catalogue.compagnie (code),
    garantie_code  varchar(10)  NOT NULL REFERENCES catalogue.garantie (code),
    libelle        varchar(200),
    description    varchar(500),
    slogan         varchar(200),
    actif          boolean      NOT NULL,
    UNIQUE (compagnie_code, garantie_code)
);
