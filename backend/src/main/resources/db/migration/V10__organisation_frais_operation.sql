-- Frais d'opération (lot 2, questions-ouvertes P1, P27) : pourcentage de la prime nette payé par le
-- client, fixé par l'opérateur et hérité par ses réseaux. NULL : taux par défaut de la plateforme
-- (walloo.frais-operation.taux-defaut, 5 %), qui s'applique aussi aux ventes sans code vendeur.

ALTER TABLE organisation.operateur
    ADD COLUMN taux_frais_operation numeric(5, 2) CHECK (taux_frais_operation BETWEEN 0 AND 100);
