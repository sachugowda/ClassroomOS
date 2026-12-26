BEGIN;
CREATE SCHEMA classroom_private;
REVOKE ALL ON SCHEMA classroom_private FROM PUBLIC;
CREATE TABLE classroom_private.users(
 name text PRIMARY KEY, role text NOT NULL CHECK(role IN ('faculty','student')),
 section text, salt text NOT NULL, verifier bytea NOT NULL,
 CHECK ((role='faculty' AND section IS NULL) OR
        (role='student' AND section IS NOT NULL AND section IN ('A','B','C'))));
CREATE UNIQUE INDEX single_faculty ON classroom_private.users(role) WHERE role='faculty';
CREATE TABLE classroom_private.sessions(
 id text PRIMARY KEY, name text NOT NULL REFERENCES classroom_private.users(name), expires bigint NOT NULL);
CREATE INDEX session_expiry ON classroom_private.sessions(expires);
CREATE TABLE classroom_private.reports(
 room text NOT NULL, day text NOT NULL, section text NOT NULL, step integer NOT NULL,
 topic text NOT NULL, name text REFERENCES classroom_private.users(name),
 status text NOT NULL CHECK(status IN ('help','working','finished')), updated bigint NOT NULL,
 PRIMARY KEY(room,step,name));
CREATE INDEX latest_reports ON classroom_private.reports(updated DESC);
REVOKE ALL ON ALL TABLES IN SCHEMA classroom_private FROM PUBLIC;
COMMIT;
