-- 013: only the owner's account can use the tracker tables.
-- Run in the Supabase SQL editor, after signing in on the phone. Safe to run again.
-- The steps are in prds/009-db-lockdown.md.

BEGIN;

DO $$
DECLARE
  owner_id UUID;
  table_name TEXT;
BEGIN
  IF (SELECT count(*) FROM auth.users) <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one account in auth.users, found %', (SELECT count(*) FROM auth.users);
  END IF;
  SELECT id INTO owner_id FROM auth.users;

  FOREACH table_name IN ARRAY ARRAY['goals', 'metrics', 'log_entries', 'nudges', 'why_messages'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('DROP POLICY IF EXISTS owner_only ON public.%I', table_name);
    EXECUTE format(
      'CREATE POLICY owner_only ON public.%I FOR ALL TO authenticated
         USING ((SELECT auth.uid()) = %L::uuid) WITH CHECK ((SELECT auth.uid()) = %L::uuid)',
      table_name, owner_id, owner_id
    );
    -- RLS alone would give signed-out reads an empty result, which the app
    -- would cache as "no metrics". Without permission they fail instead.
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', table_name);
  END LOOP;
END $$;

-- Tables added later start closed to the anon key too. They still need RLS and a policy.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;

COMMIT;

-- Every row should say rls_on = true and anon_can_read = false.
SELECT c.relname AS table_name,
       c.relrowsecurity AS rls_on,
       has_table_privilege('anon', c.oid, 'SELECT') AS anon_can_read
FROM pg_class c
WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm')
ORDER BY 1;

-- To undo:
--   GRANT ALL ON goals, metrics, log_entries, nudges, why_messages TO anon;
--   ALTER TABLE goals DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE metrics DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE log_entries DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE nudges DISABLE ROW LEVEL SECURITY;
--   ALTER TABLE why_messages DISABLE ROW LEVEL SECURITY;
