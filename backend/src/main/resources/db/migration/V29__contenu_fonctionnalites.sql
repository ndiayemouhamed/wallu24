-- Feature flags de l'application mobile, gérés dans le back office (plateforme seulement).
-- Une fonctionnalité est active pour un appareil si : actif, plateforme cochée, version de
-- l'application >= version_min (si renseignée) et appareil dans les « pourcentage » % premiers
-- (tirage stable : CRC32(code:appareil) mod 100). Les seuils de mise à jour de l'application
-- installée (build minimum, build conseillé, lien) sont dans common.parametre (clés application.*).
CREATE TABLE contenu.fonctionnalite (
    code         varchar(40)  PRIMARY KEY CHECK (code ~ '^[a-z][a-z0-9_]{1,39}$'),
    libelle      varchar(80)  NOT NULL CHECK (length(trim(libelle)) >= 2),
    description  varchar(300),
    actif        boolean      NOT NULL DEFAULT false,
    android      boolean      NOT NULL DEFAULT true,
    ios          boolean      NOT NULL DEFAULT true,
    web          boolean      NOT NULL DEFAULT true,
    version_min  varchar(20)  CHECK (version_min ~ '^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$'),
    pourcentage  integer      NOT NULL DEFAULT 100 CHECK (pourcentage BETWEEN 0 AND 100),
    version      integer      NOT NULL DEFAULT 0,
    modifie_le   timestamptz  NOT NULL
);
