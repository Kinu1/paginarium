-- Execute após as migrações, com a role proprietária do esquema.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'paginarium_runtime') THEN
    CREATE ROLE paginarium_runtime LOGIN NOINHERIT;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname = 'paginarium_runtime'
      AND (NOT rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
  ) OR EXISTS (
    SELECT 1 FROM pg_auth_members WHERE member = 'paginarium_runtime'::regrole
  ) THEN
    RAISE EXCEPTION 'A role paginarium_runtime deve ter somente privilégios de aplicação.';
  END IF;
END $$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC, paginarium_runtime;
GRANT USAGE ON SCHEMA public TO paginarium_runtime;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM paginarium_runtime;
REVOKE ALL ON TABLE
  public."Book", public."BookCover", public."Reading", public."JournalYear",
  public."Competition", public."PersonalChallenge", public."AuthSession", public."BookDraft",
  public._prisma_migrations
FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public."Book", public."BookCover", public."Reading", public."JournalYear",
  public."Competition", public."PersonalChallenge", public."AuthSession"
TO paginarium_runtime;
GRANT SELECT, INSERT, UPDATE ON TABLE public."BookDraft" TO paginarium_runtime;

-- Confirma que propriedade ou grants herdados de PUBLIC não liberaram DDL ou metadados.
DO $$
BEGIN
  IF has_database_privilege('paginarium_runtime', current_database(), 'CREATE')
    OR has_schema_privilege('paginarium_runtime', 'public', 'CREATE')
    OR has_table_privilege('paginarium_runtime', 'public._prisma_migrations', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
    OR EXISTS (
      SELECT 1 FROM pg_class AS relation
      JOIN pg_namespace AS schema ON schema.oid = relation.relnamespace
      WHERE schema.nspname = 'public'
        AND relation.relowner = 'paginarium_runtime'::regrole
    ) THEN
    RAISE EXCEPTION 'A role paginarium_runtime tem acesso administrativo ao esquema.';
  END IF;
END $$;

COMMIT;
