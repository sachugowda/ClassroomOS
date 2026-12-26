# ClassroomOS hosted rehearsal

Use only synthetic accounts in a separate project. This is a single-process rehearsal for one faculty member and DSA sections A, B and C. Saved faculty workspaces live in PostgreSQL. Unsaved edits stay in the current tab. The faculty browser still supplies the approved snapshot when starting a room. Active rooms expire after four hours or on restart. PostgreSQL retains accounts, eight-hour sessions, section membership and the last self-report per room, student and step. Self-reports do not establish attendance or mastery.

## Setup

1. Use Node 24 and run `npm ci`. Apply `supabase/migrations/20261226000100_pilot.sql` once in an empty test project. Keep classroom_private outside exposed API schemas. There is no SQLite import.
2. Use a dedicated non-owner login named `classroom_runtime` without BYPASSRLS. Grant USAGE on classroom_private, SELECT and INSERT on users, SELECT, INSERT and DELETE on sessions and SELECT, INSERT and UPDATE on reports. With the login in place, apply `supabase/migrations/20261226000200_faculty_workspace.sql` once before deploying the updated server. It grants the runtime access through an RLS policy on workspaces. For a new database using a different role, replace the role name in the policy and grants before applying. A database owner running the local rehearsal can run both migrations without a runtime role. Keep credentials in server secrets. Set CLASSROOM_DATABASE_URL to a PostgreSQL connection URL with a percent-encoded password and no query parameters. Use a direct or session pooler endpoint. Remote connections verify TLS. If needed, supply the provider CA certificate in CLASSROOM_CA (PEM). Never disable verification.
3. With that environment, run `npm run bootstrap:pg` once in a private terminal. Save the generated faculty credentials privately. Never run bootstrap as a deploy command or in CI logs.
4. In Railway, use a single replica behind HTTPS, with start command `npm run cloud` and CLASSROOM_ORIGIN set to the exact public origin such as `https://class.example.org` without a trailing slash. Supply the database settings from step 2. Railway supplies PORT. Allow only the trusted HTTPS proxy to reach the service. The browser must send the configured host and POST origin. The demo and SQLite pilot remain loopback-only.
5. Check /login in separate faculty and student profiles. Create synthetic A and B users. Verify B cannot enter A, send a help request from A, rejoin, compare the roster, end class, then restart and check stored reports. A restart ends live rooms. Do not deploy during a class.
6. Remove the disposable test project or clear test records after evaluation. Before using real identities, review institutional approvals, retention and deletion, identity recovery, access controls, server-side lesson approval, edge rate limits and physical-device load. The current sign-in guard uses one-minute windows with 180 attempts per process and six per username.

## Repeat the rehearsal

Run `npm run cohort -- 52157` for 90 seeded clients with temporary SQLite storage. Vary the seed to change activity choices, reports and rejoins. For PostgreSQL, create a fresh disposable database called cohort_test on 127.0.0.1, apply both migrations and set COHORT_DATABASE_URL to its local URL before running the same command. The test writes generated users and reports. Dispose of the database after each run. Never point this test at a shared database.

The rehearsal checks sign-in, section isolation, stack exercise logic, report persistence and totals, rejoin identity, stale submissions, independent steps and room closure. It does not measure 90 simultaneous browsers, Wi-Fi performance or educational outcomes.

References: [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres) and [Railway networking](https://docs.railway.com/networking/troubleshooting/application-failed-to-respond).
