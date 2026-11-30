-- Barèmes de la responsabilité civile Auto (PLAN T8), un montant annuel en FCFA par
-- (compagnie, catégorie, énergie, puissance fiscale, remorque).
--
-- Données versionnées, pas du code : rechargées au démarrage depuis docs/tarification/
-- quand leur contenu change (empreinte dans pricing.referentiel).

CREATE TABLE pricing.referentiel (
    nom        varchar(40) PRIMARY KEY,
    empreinte  char(64)    NOT NULL,
    charge_le  timestamptz NOT NULL
);

CREATE TABLE pricing.tarif_rc (
    compagnie    varchar(20) NOT NULL,
    categorie    varchar(10) NOT NULL,
    energie      varchar(20) NOT NULL
        CHECK (energie IN ('ESSENCE', 'DIESEL', 'HYBRIDE_ESSENCE', 'HYBRIDE_DIESEL', 'ELECTRIQUE')),
    puissance_cv integer     NOT NULL CHECK (puissance_cv BETWEEN 1 AND 50),
    remorque     boolean     NOT NULL,
    montant_fcfa integer     NOT NULL CHECK (montant_fcfa > 0),
    source       varchar(60) NOT NULL,
    PRIMARY KEY (compagnie, categorie, energie, puissance_cv, remorque)
);
