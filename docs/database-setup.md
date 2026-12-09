# Prisma Postgres setup and team handoff

## Database decision — 2026-11-11

Use hosted **Prisma Postgres (PostgreSQL 17) with Prisma ORM 7**. Devin explicitly
requested managing the database through prisma.io. This supersedes the earlier
local MySQL proposal. Prisma Console manages the hosted database; Prisma Studio
browses records; Prisma ORM connects backend code. The editor/GitHub extension
does not provision a database or supply credentials.

The supplied `gradpath_complete_database.sql` MySQL dump is the schema reference.
Its design is translated into PostgreSQL models and versioned migrations.
All 26 models, relationships, enums, original business check constraints, and
update-time triggers are retained. Unsigned fields become signed PostgreSQL numbers
with nonnegative checks, so the positive range of BIGINT is smaller. PostgreSQL text
comparisons are case-sensitive by default, unlike the legacy MySQL collation; agree
on email normalization and other case-insensitive uniqueness before authentication
implementation. Original SQL is a historical reference, not an installation script.

## Create your database in the website

1. Open https://console.prisma.io/ and sign in using your GitHub account or preferred
   email. No account has been created on your behalf.
2. Create a project named **GradPath**, then a **Prisma Postgres** database for
   development. Select an appropriate region and review the displayed plan before
   completing creation. No paid resources are required by this repository.
3. Open the database's **Connect** panel. Select standard PostgreSQL connection
   strings. Use the pooled URL for the application and the direct URL for migrations.
   These start with `postgres://` or `postgresql://`; this project does not use a
   `prisma+postgres://` Accelerate URL.
4. In VS Code, open the repository's private `.env` file. Replace its placeholders:

```dotenv
DATABASE_URL="PASTE_YOUR_POOLED_POSTGRESQL_URL_HERE"
DIRECT_URL="PASTE_YOUR_DIRECT_POSTGRESQL_URL_HERE"
PORT=3001
```

Keep the URLs' SSL parameters. If the Connect panel provides only a direct standard
PostgreSQL URL, it can be used in both variables for initial development. Do not paste
URLs into chat, issues, screenshots, or committed files. `.env.example` is the
non-secret template. The obsolete local MySQL credential backup has been removed.

## Install, migrate, seed, and run

Prerequisites: Node meeting `package.json` engines, npm, internet access to the
hosted database. Docker is no longer required for the application.
Run in the `team-project-app` folder. For a fresh checkout, run `cp .env.example .env`
before filling in the URLs. Do not overwrite an already configured `.env`.

```bash
npm ci
npm run db:generate
npm run db:migrate
npm run db:seed
npm run db:check
npm run server:dev
```

`db:migrate` creates the schema in a **new, empty development PostgreSQL database**.
Do not point it at a production database, the old MySQL database, or an existing
populated PostgreSQL database without a reviewed baseline. Migrations and seed
create fictional data, not student records.

In another terminal, verify the server:

```bash
curl --fail http://127.0.0.1:3001/health/db
npm run dev
```

Expected response: `{"database":"connected"}`. `db:check` must confirm that Prisma
can read the fictional profile and its two interests. The backend runs on port 3001
by default and binds to `0.0.0.0` so hosting can reach it. Set `HOST=127.0.0.1`
for loopback-only local access. Vite runs the frontend separately. The frontend now reads and saves through relative `/api/profile` requests.
Vite proxies `/api` to loopback port 3001.
The GET/PATCH endpoints are implemented by Devin; Nick integrates the frontend,
and John owns application wiring and integration verification.

## Host the backend with Prisma Compute

For the **grad-path** project and the **backend-database** branch, use the
[preview deployment instructions](prisma-preview.md). They configure the Composer
entry and GitHub Actions workflow without merging into main.

The package names its backend entry point with `"start": "bun server/index.ts"`.
Prisma Compute supplies the Bun runtime; local Node development can continue with
`npm run server:dev`. The existing Node HTTP server is compatible with Bun.
`npm run build` first generates Prisma Client, then builds the frontend. Generation
does not require database credentials; migrations require `DIRECT_URL`, and the
running backend requires `DATABASE_URL`.

Commit the PostgreSQL transition and hosting changes and push them to the branch
selected in Prisma's connected repository settings, then retry deployment. A local
file change alone is not visible to Prisma. Publication has not been performed here.
If selecting a repository directory, use the directory containing `package.json`
(the root of this Git repository).

Set `GRADPATH_DATABASE_URL` privately in Prisma's environment settings for
Preview scope or the backend-preview environment, using your existing development database URL.
Prisma Cloud reserves DATABASE_URL for its own database wiring, so the Composer
service uses a custom secret name. Local `.env` keeps DATABASE_URL and DIRECT_URL;
DIRECT_URL is only needed for the separate migration commands.
Your local `.env` is ignored by Git and
is not uploaded. Use a development database for previews. Allow the platform to set
`PORT` if it provides one. `/health` returns server liveness; `/health/db` checks the
database connection. Run migrations/seeds separately against the intended database;
this start command does not perform them. This entry point serves the backend
health endpoints and development-only GET/PATCH `/api/profile`; serving the React
frontend and wiring it to the API are separate work. See [profile API handoff](profile-api-implementation.md).

Reference: https://www.prisma.io/docs/compute/environment-variables

## Browse records

Return to the same project/database in Prisma Console and open its Studio/data
browser. After seeding, browse `users`, `student_profiles`, and `profile_interests`.
The fixture is **Demo Student**, ID **900001**, email
**demo.student@example.invalid**, with no login password. This fictional email
is unrelated to the real account email you use to sign into Prisma Console.
You can also open a local Studio interface using `npm run db:studio`.

## Team collaboration and dependencies

The proposed collaboration approach is one designated **shared hosted development
database**, with version-controlled migrations and idempotent fictional seeds.
Devin owns the database project and grants teammates access through Prisma Console
workspace/project invitations supported by the chosen plan. Share credentials only
through the team's private secret-sharing channel; never commit them.

Ian owns reviewed models and migrations; Devin owns the profile API seed completion.
Coordinate shared-schema changes: one migration
owner at a time, review SQL in a PR, and apply committed migrations with
`npm run db:migrate`. Do not rewrite migrations already applied to PostgreSQL.
Use a separate disposable development database for authoring migrations with
`npm run db:migrate:dev -- --name describe_change`; provision a separate shadow
database if Prisma cannot create one automatically. Do not reset the shared database
or use it as a shadow database. Seed may be repeated without duplicate fixture rows;
it does not reset edited fixture values or erase teammates' data.

Devin owns GET/PATCH profile endpoints, backend validation, transactional persistence,
seed completion, and backend/database tests (#48/#49/#55). John owns contract
coordination, application wiring, setup coordination, and integration verification.
Nick owns frontend API integration. John confirmed this allocation and the opaque
identity mapping on November 12, 2026. Reuse `server/db.ts` only on the backend.
The API maps database ID 900001 to sample-current-student-001, formats academic
values, and selects one fictional development profile. Never use `VITE_` for secrets.
Production authentication is not implemented; replace demo selection with verified
identity and ownership checks before enabling these routes outside development.

## Legacy MySQL transition

The old local MySQL container, fictional-data volume, Docker network, and image
were removed on 2026-11-11. The obsolete `.env.mysql.local` credential backup and
duplicate archived MySQL migration were also removed. Git history retains the old
migration if needed. The obsolete `gradplanner_full_database.sql` has been replaced
by the supplied `gradpath_complete_database.sql` schema-only MySQL dump.
The dump is a design reference, not a PostgreSQL installation script.
The active PostgreSQL migrations, seed, and private `.env` are preserved. This was
a fresh PostgreSQL setup, not an in-place data migration.

## Verification and private configuration

Run `npm run typecheck:server`, `npm run lint`, `npm test`, `npm run build`, and
`npx prisma validate`. See [verification status](database-verification.md).

```bash
git check-ignore .env .env.local local.pem local.key local.db
git ls-files '.env*' '*.pem' '*.key' '*.db' '*.sqlite*'
git status --short
```

Only `.env.example` should be tracked among those patterns. Generated Prisma client,
private keys, local databases, and actual environment files are ignored. Review
staged diffs before committing; ignore rules do not erase past credential exposures.

## Completion evidence

Related backlog: [#26](https://github.com/Group-12-Project/team-project-app/issues/26),
[#5](https://github.com/Group-12-Project/team-project-app/issues/5).

Non-secret configuration: [environment template](../.env.example),
[ignore rules](../.gitignore), [Prisma config](../prisma.config.ts),
[models](../prisma/schema.prisma), [migrations](../prisma/migrations),
[fictional seed](../prisma/seed.ts), [connection check](../scripts/check-db.ts).

The earlier local MySQL setup was committed as `2c9a5f5` and was not pushed because
publication was declined. The PostgreSQL transition is a subsequent local change;
its final commit/PR URL still needs recording. Hosted PostgreSQL migration, seed,
and connection checks now passed; see [verification evidence](database-verification.md).
Do not use the old MySQL connection check as proof of a hosted Prisma Postgres connection.

Official guide: https://www.prisma.io/docs/postgres

## Corrected schema reference

The supplied dump contains 26 tables. The follow-up migration
`20261111000300_align_complete_database` adds advisor assignments, weekly time
preferences, the advisor user role, and student education/attendance fields. It
also corrects the opportunity/course-history foreign keys to use ON DELETE SET NULL.
The already-applied initial migration is retained; no existing table is dropped.
Business checks for assignment dates and weekly time ranges are enforced in SQL.
Run `npm run db:migrate` to apply the correction, then regenerate the Prisma client.
The MySQL collation is not reproduced: PostgreSQL text uniqueness remains
case-sensitive, as described above.


## Sprint 2 integrated frontend and isolated verification (November 15)

For the current authenticated backend, follow the [Sprint 3 setup](sprints/sprint-3-backend.md).
The original Sprint 2 frontend and demo flag below describe that release.

Ian selected Devin's existing PostgreSQL backend for this integration. Copy the
placeholder-only `.env.example` privately and set `ENABLE_DEMO_PROFILE_API=true`
for local fictional data. Start `npm run server:dev` and `npm run dev` in separate
terminals. Open My Profile, edit name/interests/goal, then save or cancel.
`HOST=127.0.0.1` is the default. Do not expose demo identity to public users.
If changing the backend port, set `PROFILE_API_TARGET=http://127.0.0.1:PORT`
when starting Vite. This is proxy configuration, never a credential.

Provide **TEST_DATABASE_URL** for a separately provisioned empty PostgreSQL database
whose name ends in `_test`, distinct from DATABASE_URL. Run `npm run test:database`.
The wrapper selects that URL for migrations and fixtures, never the shared dev
URL. It applies migrations, idempotent fictional seeds, and runs real HTTP and
restart assertions. It removes its random user fixture; baseline fictional seeds
remain in the test database. Never use a shared working database as a test DB.
The API harness now requires this wrapper even for `db:verify-profile-api`.

Current results and per-issue evidence: [verification](sprint2-verification.md).
Each teammate must personally complete the [release checklist](sprint2-release-checklist.md).
The existing hosted verification record is prior backend evidence, not proof of
each member's integrated frontend run. No hosted credentials were available or
used in this integration session.

## Required local database setup for every teammate

The assignment requires **both each member's local database and a shared cloud
integration database**. Cloud access alone does not satisfy the local requirement.
PostgreSQL 17 fits the existing relational models, foreign keys and atomic profile
updates; Prisma keeps SQL access separate from the React interface. Reuse Devin's
shared Prisma Postgres development environment only for team-approved integration.

On a fresh checkout, install PostgreSQL 17 (macOS: `brew install postgresql@17`;
on other systems install PostgreSQL and put its tools on PATH). Then:

```sh
npm ci
npm run db:local:init
npm run db:generate
npm run db:migrate
npm run db:seed
npm run db:check
npm run test:database
npm run server:dev
# Second terminal:
npm run dev
```

The helper binds PostgreSQL to loopback port 55438, writes random credentials to
ignored private `.env`/`.local-postgres` files, and creates `gradpath_local` plus
`gradpath_local_test`. It refuses to replace existing configuration. Set
`POSTGRES_BIN` to the PostgreSQL bin directory if tools cannot be found. Set
`LOCAL_POSTGRES_PORT` consistently for init/start if the default port is occupied.
After reboot use `npm run db:local:start`; stop with `npm run db:local:stop`.
Stop preserves all records. No login service or cloud resource is created.
Use individual non-administrator accounts in the shared cloud database; the
local helper's cluster administrator is only for its isolated fictional cluster.

If `.env` already exists, keep it private and configure separate local databases
manually or use a fresh checkout. Do not replace a teammate's hosted credentials.
The helper has been tested for init, stop/start and refusing a second init.

### Required team database verification table

Agent execution is separate from personal verification. Replace Pending only
when the named person actually performs and records the operation/date.

| Member | Local connection / operation test | Result | Shared cloud operation | Result |
| --- | --- | --- | --- | --- |
| Ian-Peterson | Install, migrate, seed, app save/read/restart | Personal run pending; agent isolated run passed Nov 15 | Verify updated cross-member record | Pending |
| johnmi-works | Same local setup and operations | Pending | Create fictional shared verification record | Pending |
| dsehgal-projects | Same local setup and operations | Pending; prior hosted backend evidence is separate | Retrieve John's shared verification record | Pending |
| nwhitton-hash | Same local setup and operations | Pending | Update that agreed fictional record | Pending |

Agree on a disposable fictional record and authorized identity mapping before the
shared test. The current profile API intentionally selects a single demo identity;
use the team-approved fixture and record its opaque public ID, not credentials.
Record timestamp, actor, previous/updated fictional value and verifier. Do not
change a teammate's working profile or reset/reseed the shared database for this.
