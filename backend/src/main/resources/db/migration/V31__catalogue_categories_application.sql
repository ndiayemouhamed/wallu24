-- Titre et sous-titre des catégories dans l'application mobile, administrables dans le back office
-- (06/12/2026). Le libellé reste le nom officiel de la catégorie.
ALTER TABLE catalogue.sous_branche
    ADD COLUMN titre_application      varchar(60),
    ADD COLUMN sous_titre_application varchar(100);

-- Bases déjà chargées : reprend les textes affichés jusqu'ici par l'application (codés en dur).
-- Base neuve : le catalogue est chargé après les migrations, depuis docs/catalogue/.
UPDATE catalogue.sous_branche SET titre_application = v.titre, sous_titre_application = v.sous_titre
FROM (VALUES
    ('CAT1', 'Voiture', 'Particulier, tourisme, professionnel'),
    ('CAT2', 'Transport (privé) de marchandises', 'Camionnettes et camions'),
    ('CAT3', 'Transport (public) de marchandises', 'Camions de transport'),
    ('CAT4', 'Transport (public) de voyageurs', 'Bus, cars, taxis'),
    ('CAT5', 'Moto (2, 3, 4 roues)', 'Motos, scooters, tricycles')
) AS v (categorie, titre, sous_titre)
WHERE catalogue.sous_branche.categorie = v.categorie;
