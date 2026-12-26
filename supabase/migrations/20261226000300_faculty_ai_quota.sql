BEGIN;
CREATE TABLE classroom_private.ai_quota(
 owner text PRIMARY KEY REFERENCES classroom_private.users(name),
 used integer NOT NULL CHECK(used>0)
);
REVOKE ALL ON classroom_private.ai_quota FROM PUBLIC;
ALTER TABLE classroom_private.ai_quota ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='classroom_runtime') THEN
  GRANT SELECT,INSERT,UPDATE ON classroom_private.ai_quota TO classroom_runtime;
  CREATE POLICY quota_server ON classroom_private.ai_quota FOR ALL TO classroom_runtime USING(true) WITH CHECK(true);
 END IF;
END $$;
COMMIT;
