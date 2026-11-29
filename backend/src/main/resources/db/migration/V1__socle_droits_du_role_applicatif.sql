-- Socle : droits du rôle applicatif sur les schémas des modules.
--
-- Deux rôles PostgreSQL :
--   * le propriétaire (celui qui exécute Flyway) crée et modifie les tables ;
--   * le rôle applicatif ${app_role} ne fait que lire et écrire des lignes.
-- Le rôle applicatif doit exister avant la migration (docker/postgres/init en local,
-- script d'initialisation dans les tests).

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${app_role}') THEN
        RAISE EXCEPTION 'Rôle applicatif "%" absent : le créer avant de lancer les migrations', '${app_role}';
    END IF;
END
$$;

GRANT USAGE ON SCHEMA common, iam, organisation, catalogue, pricing TO ${app_role};

-- Toute table ou séquence créée plus tard par le propriétaire dans ces schémas
-- est accessible en DML au rôle applicatif. Les tables qui doivent rester
-- en ajout seul (journal d'audit) retirent explicitement UPDATE et DELETE.
ALTER DEFAULT PRIVILEGES IN SCHEMA common, iam, organisation, catalogue, pricing
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${app_role};
ALTER DEFAULT PRIVILEGES IN SCHEMA common, iam, organisation, catalogue, pricing
    GRANT USAGE, SELECT ON SEQUENCES TO ${app_role};
