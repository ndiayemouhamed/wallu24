-- « Supprimer ce devis » (Mes simulations) : le devis est masqué au client, pas effacé (traces du calcul).
ALTER TABLE souscription.devis ADD COLUMN masque boolean NOT NULL DEFAULT false;

-- Moyen et date du paiement qui a activé le contrat (« Payé par Wave », historique du contrat).
ALTER TABLE souscription.contrat ADD COLUMN moyen_paiement varchar(15);
ALTER TABLE souscription.contrat ADD COLUMN paye_le timestamptz;
