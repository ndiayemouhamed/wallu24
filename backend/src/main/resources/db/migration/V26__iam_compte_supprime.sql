-- Suppression du compte par le client (paramètres du compte, application mobile).
--
-- Le compte n'est pas effacé : ses contrats sont archivés (souscription) et doivent rester
-- rattachés à une identité. Le numéro est libéré (le client peut se réinscrire) et gardé
-- à part pour les documents des contrats archivés ; le code secret est effacé.

ALTER TABLE iam.account DROP CONSTRAINT account_statut;
ALTER TABLE iam.account ADD CONSTRAINT account_statut CHECK (statut IN ('ACTIF', 'INACTIF', 'SUPPRIME'));

ALTER TABLE iam.account
    ADD COLUMN supprime_le       timestamptz,
    ADD COLUMN telephone_archive varchar(16);

ALTER TABLE iam.account ADD CONSTRAINT account_supprime_date CHECK ((statut = 'SUPPRIME') = (supprime_le IS NOT NULL));

ALTER TABLE iam.account DROP CONSTRAINT account_au_moins_un_identifiant;
ALTER TABLE iam.account ADD CONSTRAINT account_au_moins_un_identifiant
    CHECK (telephone IS NOT NULL OR login IS NOT NULL OR statut = 'SUPPRIME');

COMMENT ON COLUMN iam.account.telephone_archive IS 'Numéro du compte au moment de sa suppression, pour les contrats archivés.';
