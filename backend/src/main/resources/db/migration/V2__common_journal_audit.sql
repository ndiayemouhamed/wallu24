-- Journal d'audit, en ajout seul (PLAN T3).
--
-- Deux protections indépendantes :
--   1. droits : le rôle applicatif ${app_role} ne peut que lire et insérer ;
--   2. triggers : UPDATE, DELETE et TRUNCATE échouent pour tout le monde, propriétaire compris.
-- Supprimer ou désactiver ces triggers demande une migration, donc une revue.

CREATE TABLE common.audit_event (
    id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    survenu_le       timestamptz NOT NULL,
    enregistre_le    timestamptz NOT NULL DEFAULT now(),
    action           varchar(100) NOT NULL
        CONSTRAINT audit_event_action_format CHECK (action ~ '^[A-Z][A-Z0-9_]*(\.[A-Z][A-Z0-9_]*)+$'),
    resultat         varchar(10) NOT NULL
        CONSTRAINT audit_event_resultat CHECK (resultat IN ('SUCCES', 'ECHEC')),
    acteur_compte_id uuid,
    operateur_id     uuid,
    cible_type       varchar(50),
    cible_id         varchar(100),
    adresse_ip       varchar(45),
    correlation_id   varchar(64),
    details          jsonb       NOT NULL DEFAULT '{}'::jsonb
        CONSTRAINT audit_event_details_objet CHECK (jsonb_typeof(details) = 'object')
);

COMMENT ON TABLE common.audit_event IS 'Journal d''audit en ajout seul : ni UPDATE, ni DELETE, ni TRUNCATE.';

CREATE INDEX audit_event_operateur_idx ON common.audit_event (operateur_id, survenu_le);
CREATE INDEX audit_event_acteur_idx    ON common.audit_event (acteur_compte_id, survenu_le);
CREATE INDEX audit_event_action_idx    ON common.audit_event (action, survenu_le);

-- 1. Droits : on retire ce que les droits par défaut (V1) ont accordé.
REVOKE UPDATE, DELETE, TRUNCATE ON common.audit_event FROM ${app_role};

-- 2. Triggers.
CREATE FUNCTION common.audit_event_interdire_modification() RETURNS trigger
    LANGUAGE plpgsql AS
$$
BEGIN
    RAISE EXCEPTION 'common.audit_event est en ajout seul : % interdit', TG_OP
        USING ERRCODE = 'insufficient_privilege';
END
$$;

CREATE TRIGGER audit_event_pas_de_modification
    BEFORE UPDATE OR DELETE ON common.audit_event
    FOR EACH ROW EXECUTE FUNCTION common.audit_event_interdire_modification();

CREATE TRIGGER audit_event_pas_de_vidage
    BEFORE TRUNCATE ON common.audit_event
    FOR EACH STATEMENT EXECUTE FUNCTION common.audit_event_interdire_modification();
