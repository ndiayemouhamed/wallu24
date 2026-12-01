-- Administration des comptes depuis le back office (BO-T9, BO-T10).
-- Blocage d'un client par un administrateur : statut INACTIF, avec motif, date et auteur
-- (à distinguer de bloque_jusqu_a, verrou temporaire après des échecs de connexion).
-- Nom et e-mail des comptes du back office (gestionnaires), facultatifs.
ALTER TABLE iam.account
    ADD COLUMN desactive_le     timestamptz,
    ADD COLUMN desactive_par    uuid,
    ADD COLUMN motif_desactivation varchar(500),
    ADD COLUMN nom_affiche      varchar(120),
    ADD COLUMN email            varchar(254);
