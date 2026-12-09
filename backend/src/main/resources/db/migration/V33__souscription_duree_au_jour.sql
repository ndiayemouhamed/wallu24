-- Durée au jour près (09/12/2026) : une garantie peut durer de 1 jour à 12 mois.
-- duree_mois compte les mois entiers ; il vaut 0 pour une garantie de moins d'un mois.
ALTER TABLE souscription.devis DROP CONSTRAINT IF EXISTS devis_duree_mois_check;
ALTER TABLE souscription.devis ADD CONSTRAINT devis_duree_mois_check CHECK (duree_mois BETWEEN 0 AND 12);
