BEGIN;
CREATE TABLE classroom_private.workspaces(
 owner text PRIMARY KEY REFERENCES classroom_private.users(name),
 revision integer NOT NULL CHECK (revision > 0),
 document jsonb NOT NULL CHECK (jsonb_typeof(document)='object')
);
REVOKE ALL ON classroom_private.workspaces FROM PUBLIC;
ALTER TABLE classroom_private.workspaces ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='classroom_runtime') THEN
  GRANT SELECT, INSERT, UPDATE ON classroom_private.workspaces TO classroom_runtime;
  CREATE POLICY workspace_server ON classroom_private.workspaces
    FOR ALL TO classroom_runtime USING (true) WITH CHECK (true);
 END IF;
END $$;
COMMIT;
