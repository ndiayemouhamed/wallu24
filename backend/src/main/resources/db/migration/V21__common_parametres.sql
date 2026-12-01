-- Paramètres de la plateforme modifiables dans le back office (BO-T6) : clé, valeur texte.
-- Clés : voir sn.walloo.common.api.Parametres. Une clé absente prend sa valeur par défaut.
CREATE TABLE common.parametre (
    cle         varchar(80)  PRIMARY KEY CHECK (cle ~ '^[a-z][a-zA-Z0-9._-]*$'),
    valeur      varchar(500) NOT NULL,
    modifie_le  timestamptz  NOT NULL,
    modifie_par uuid
);
