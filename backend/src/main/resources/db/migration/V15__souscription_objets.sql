-- Mes objets (L2-T19) : véhicules du client, ajoutés à la main ou à la souscription (paiement confirmé).
-- Marque, modèle et fin de visite technique sont facultatifs. « vehicule » garde le véhicule du dernier
-- contrat payé (catégorie, énergie, valeurs…) pour préremplir la simulation « Assurer ce véhicule ».
CREATE TABLE souscription.objet (
    id                   uuid         PRIMARY KEY,
    client_id            uuid         NOT NULL,                -- compte iam (profil CLIENT)
    immatriculation      varchar(30)  NOT NULL,
    immatriculation_cle  varchar(30)  NOT NULL,                -- majuscules, sans espaces ni tirets (P5)
    marque               varchar(40),
    modele               varchar(40),
    annee                integer      NOT NULL CHECK (annee >= 1950),
    puissance_fiscale_cv integer      NOT NULL CHECK (puissance_fiscale_cv >= 1),
    fin_visite_technique date,
    vehicule             jsonb,
    cree_le              timestamptz  NOT NULL,
    modifie_le           timestamptz  NOT NULL,
    CONSTRAINT objet_unique_par_client UNIQUE (client_id, immatriculation_cle)
);

-- Véhicules déjà payés avant cette version : ils apparaissent sans saisie (dernier contrat de chaque plaque).
INSERT INTO souscription.objet (id, client_id, immatriculation, immatriculation_cle, annee, puissance_fiscale_cv, vehicule, cree_le, modifie_le)
SELECT DISTINCT ON (c.client_id, c.immatriculation_cle)
       gen_random_uuid(), c.client_id, d.vehicule ->> 'immatriculation', c.immatriculation_cle,
       (d.vehicule ->> 'annee')::integer, (d.vehicule ->> 'puissanceFiscaleCv')::integer, d.vehicule, c.cree_le, c.cree_le
FROM souscription.contrat c
JOIN souscription.devis d ON d.id = c.devis_id
WHERE c.statut = 'ACTIF'
ORDER BY c.client_id, c.immatriculation_cle, c.date_fin DESC;
