# Sprint 3 backend setup and handoff

## Local setup

Use Node 22.12 or newer and a private PostgreSQL 17 database with fictional
data. In a fresh checkout, `npm ci` and `npm run db:local:init` can initialize
local databases. For an existing checkout, see the [database setup guide](../database-setup.md).
On Windows, set `POSTGRES_BIN` to PostgreSQL's `bin` directory in PowerShell
before running the local database helper:

```powershell
$env:POSTGRES_BIN = 'C:\Program Files\PostgreSQL\17\bin'
```

Set `DIRECT_URL` to the migration login and run:

```sh
npm run db:generate
npm run db:migrate
```

For provisioning, run `npm run db:seed` with `DATABASE_URL` temporarily pointing
to the same database through the migration login. Set
`SPRINT3_STUDENT_1_PASSWORD` and `SPRINT3_STUDENT_2_PASSWORD` through a private
environment or ignored local `.env`. Use distinct passwords of 12–256 characters.
The fixture accounts are `demo.student@example.invalid` and
`second.student@example.invalid`. Provisioning updates password hashes and
revokes prior sessions while preserving existing profile edits. Seeding with
both variables unset still initializes the Sprint 2 fictional profile.

Set `DATABASE_URL` back to the restricted runtime login and remove provisioning
passwords from the server environment. Start `npm run server:dev` and
`npm run dev` in separate terminals. The [browser verification guide](sprint-3-session-ui.md)
describes the integrated sign-in and profile history screens.

## macOS startup troubleshooting

Ian reported `ECANCELED` from `tsx` during local backend startup. His follow-up reports successful startup of an esbuild-bundled backend using the application code at `2997502`, with PostgreSQL connection, both account sign-ins through Vite, separate profiles, wrong-password rejection, and session revocation on sign-out.

Ian supplied these exact commands to run from the repository root after installing dependencies, generating the Prisma client, migrating/provisioning the fictional database, and configuring the runtime connection above. PostgreSQL must already be running.

```sh
./node_modules/.bin/esbuild server/index.ts --bundle \
  --platform=node --packages=external --format=esm \
  --outfile=node_modules/.cache/gradpath/server.mjs

node node_modules/.cache/gradpath/server.mjs
```

Keep that backend terminal open. In a second terminal at the same repository root, run `npm run dev` if Vite is not already running. Re-run the bundle command after backend code or candidate changes; this direct Node command does not watch source files. The generated bundle is inside ignored `node_modules`.

This bypasses the `tsx` loader; it does not establish that `npm run server:dev` itself was fixed. Ian's reported macOS runtime checks apply to `2997502`. The same bundle flags and `node --check` passed locally on fix candidate `bc6f21b` using Windows/Node 26.13; that compile/syntax check did not start the backend or perform a database/sign-in check. Record actual runtime results in the [acceptance record](sprint-3-acceptance.md).

## Runtime database permissions

On a fresh disposable PostgreSQL database, apply migrations with a separate
owner login. As the role administrator, create `gradpath_runtime` with
`LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT`, no role memberships,
and a privately set password. In interactive psql, use
`\password gradpath_runtime` to set it without putting it in SQL or shell history.
As the schema owner, apply
[`scripts/sprint3-runtime-grants.sql`](../../scripts/sprint3-runtime-grants.sql)
to that database. These grants assume a fresh PostgreSQL 17 database where
`PUBLIC` lacks `CREATE` on the public schema. Inventory inherited and public
grants if applying this elsewhere.

The runtime can read profile and reference tables and lookup columns on
`users`, update preferred name and career goal, replace profile interests,
create/read/delete sessions, and insert/read profile-change events. It has
usage on the two sequences used by inserts. The API enforces individual
account ownership. The runtime login has database-wide access to the granted
tables and columns, so protect those credentials separately.

Run the checks against disposable databases distinct from development and
named with the `_test` suffix:

- `npm run test:database` applies migrations and runs the Sprint 2 HTTP,
  database, and restart checks using `TEST_DATABASE_URL`.
- For a fresh second disposable database, apply the migrations and grants
  above. Set `TEST_DATABASE_URL` to its owner login and
  `SPRINT3_TEST_RUNTIME_URL` to the restricted login on the same database.
  Run `npm exec -- tsx scripts/verify-sprint3.ts`. The script seeds two
  randomized credentials, drives the HTTP API using the restricted login,
  forces an event-write failure to verify rollback, and requires SQLSTATE
  `42501` for prohibited operations.

## Verification on December 6, 2026

- `npm run lint`, `npm test` (93 tests), `npm run typecheck:server`,
  `npm run build`, `npm exec -- prisma validate`, and `git diff --check` passed.
- `npm run db:migrate` applied all three migrations on PostgreSQL 17.12.
  `npm exec -- tsx scripts/verify-sprint3.ts` passed using the restricted role.
  It exercised two-account isolation, session expiry and revocation, cross-site
  rejection, preserved field validation, concurrent duplicate saves, and
  event-write rollback. All eight prohibited SQL operations returned `42501`.
- `npm run test:database` passed on a separate PostgreSQL 17.12 database,
  including restart persistence and concurrent partial profile updates.
  The PostgreSQL adapter emitted a pg deprecation warning while both suites ran.

## Nick

> Backend contract is ready at `docs/sprints/sprint-3-session-contract.md`.
> Use relative `/api/auth/sign-in`, `/api/auth/sign-out`, and
> `/api/auth/session` URLs through Vite's existing proxy. Profile GET/PATCH
> keep their existing shape. Read `GET /api/profile/history` after sign-in and
> refresh it after a confirmed save. On sign-out or protected-route 401,
> clear profile, history, and unsaved drafts. Clear prior-account data before
> rendering a new account and ignore any in-flight responses from the previous
> session. We can provision the two fictional passwords privately.

## Ian

Use the seed and isolated verification instructions above. Verify both accounts
can sign in, then save a change to one profile and compare both profiles and
history lists. For the separate recovery database, verify restored users,
student profiles, interests, and profile-change events, including the actor
and profile references. Treat password hashes and session digests as sensitive
in backup storage. In the isolated recovery copy, revoke restored sessions
before interactive recovery testing and provision test credentials privately.
Apply equivalent runtime grants separately if using a table-only or
database-only restore that does not recreate server roles.

## John

The forward migration adds `student_sessions` and `profile_change_events`.
Sessions store token digests and expiration times. Successful sign-in removes
expired sessions for that account, sign-out revokes the current session, and
fixture credential reprovisioning revokes the account's sessions. Profile
events store actor and profile IDs, a database-generated timestamp, and changed
field names. The API shows up to 100 events. Event retention and broader expired
session cleanup need a team decision. Request throttling is deferred under #74.
The runtime grant checks are for disposable PostgreSQL. Shared-environment
permission changes and any hosted verification require coordination with Devin.
