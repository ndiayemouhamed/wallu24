-- Annulation d'un contrat et remboursement déclaré (lot « Back office complet », BO-T8, L2-T8).
-- Tant que les prestataires réels ne sont pas branchés (L2-T9), le remboursement est fait hors de
-- l'application puis déclaré dans le back office (BO-D6) : référence, date et montant.
ALTER TABLE souscription.contrat
    ADD COLUMN annule_le         timestamptz,
    ADD COLUMN annule_par        uuid,
    ADD COLUMN motif_annulation  varchar(500);

ALTER TABLE paiement.paiement
    ADD COLUMN rembourse_le        date,
    ADD COLUMN rembourse_reference varchar(100),
    ADD COLUMN rembourse_montant   bigint CHECK (rembourse_montant >= 0),
    ADD COLUMN rembourse_par       uuid,
    ADD COLUMN rembourse_declare_le timestamptz;

CREATE INDEX contrat_cree_le_idx ON souscription.contrat (cree_le);
