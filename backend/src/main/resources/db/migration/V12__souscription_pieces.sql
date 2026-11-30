-- Pièces justificatives d'un devis (P12, P31) : carte grise et pièce d'identité, recto et verso.
-- Le fichier est dans le stockage d'objets (S3) ; la table garde sa clé, son format et sa taille.
-- Données personnelles : conservées le temps du contrat + 5 ans (P13, suppression en L2-T13).
CREATE TABLE souscription.piece (
    devis_id     uuid         NOT NULL REFERENCES souscription.devis (id) ON DELETE CASCADE,
    type         varchar(25)  NOT NULL CHECK (type IN ('CARTE_GRISE_RECTO', 'CARTE_GRISE_VERSO',
                                                       'PIECE_IDENTITE_RECTO', 'PIECE_IDENTITE_VERSO')),
    cle_stockage varchar(200) NOT NULL,
    type_contenu varchar(30)  NOT NULL CHECK (type_contenu IN ('image/jpeg', 'image/png', 'application/pdf')),
    taille       integer      NOT NULL CHECK (taille > 0 AND taille <= 5242880),
    depose_le    timestamptz  NOT NULL,
    PRIMARY KEY (devis_id, type)
);
