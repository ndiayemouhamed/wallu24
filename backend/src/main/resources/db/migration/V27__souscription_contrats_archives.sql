-- Contrats d'un compte supprimé : archivés, pas effacés (couverture et obligations de l'assureur).
ALTER TABLE souscription.contrat ADD COLUMN archive_le timestamptz;

COMMENT ON COLUMN souscription.contrat.archive_le IS 'Date de suppression du compte du client ; le contrat reste visible au back office.';
