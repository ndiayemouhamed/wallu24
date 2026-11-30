-- Taxes et frais par compagnie (PLAN T9, décision T5) : paramétrables, aucune valeur par défaut.
--
-- Chaque frais est soit un taux (en pourcentage) appliqué à une base, soit un montant fixe en FCFA.
-- Bases d'un taux : RC (prime RC), GARANTIES (total des garanties), CUMUL (total des garanties +
-- frais déjà calculés, dans l'ordre). Exemple de la décomposition fournie : coût d'acte 15 000
-- (fixe), taxe d'enregistrement 10 % (CUMUL), FGA 2,5 % (RC).

CREATE TABLE pricing.frais_compagnie (
    compagnie  varchar(20)   NOT NULL,
    ordre      integer       NOT NULL CHECK (ordre >= 1),
    code       varchar(30)   NOT NULL CHECK (code ~ '^[A-Z][A-Z0-9_]*$'),
    libelle    varchar(100)  NOT NULL,
    type       varchar(10)   NOT NULL CHECK (type IN ('TAUX', 'MONTANT')),
    taux_pourcent numeric(7, 4) CHECK (taux_pourcent >= 0 AND taux_pourcent <= 100),
    base       varchar(10)   CHECK (base IN ('RC', 'GARANTIES', 'CUMUL')),
    montant    integer       CHECK (montant >= 0),
    actif      boolean       NOT NULL DEFAULT true,
    PRIMARY KEY (compagnie, code),
    UNIQUE (compagnie, ordre),
    CONSTRAINT frais_taux_complet CHECK (type <> 'TAUX' OR (taux_pourcent IS NOT NULL AND base IS NOT NULL AND montant IS NULL)),
    CONSTRAINT frais_montant_complet CHECK (type <> 'MONTANT' OR (montant IS NOT NULL AND taux_pourcent IS NULL AND base IS NULL))
);
