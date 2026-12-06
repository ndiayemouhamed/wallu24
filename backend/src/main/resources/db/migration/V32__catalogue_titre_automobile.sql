-- Catégorie 1 : « Automobile » au lieu de « Voiture » dans l'application (06/12/2026).
-- Ne touche pas un titre déjà changé dans le back office.
UPDATE catalogue.sous_branche SET titre_application = 'Automobile'
WHERE categorie = 'CAT1' AND titre_application = 'Voiture';
