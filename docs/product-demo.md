# GradPath local product demo

The product uses fictional records in PostgreSQL. It starts from the Sprint 3 profile, session, recovery, and cross-tab protections.

## Start on a Mac

Use Node 24 and PostgreSQL 17. Run the following from a fresh checkout of merged `main` or the `R4` tag. These ports let an existing GradPath checkout keep running separately.

```zsh
npm ci
export POSTGRES_BIN=/opt/homebrew/opt/postgresql@17/bin
export LOCAL_POSTGRES_PORT=55448
npm run db:local:init
npm run db:generate
npm run db:migrate

read -rs 'first?First demo student password (12+ characters): '; echo
read -rs 'second?Second demo student password (different, 12+ characters): '; echo
read -rs 'product?Product persona password (12+ characters): '; echo
SPRINT3_STUDENT_1_PASSWORD="$first" SPRINT3_STUDENT_2_PASSWORD="$second" \
  GRADPATH_PRODUCT_DEMO_PASSWORD="$product" npm run db:seed
```

Use `npm run db:local:start` with the same `LOCAL_POSTGRES_PORT` if this checkout already has its local cluster. Adjust `POSTGRES_BIN` for your PostgreSQL 17 installation. The fictional product seed requires a loopback database and refuses production mode. The local helper uses the local database owner for development. Follow [the restricted runtime setup](sprints/sprint-3-backend.md#runtime-database-permissions) before verifying production-style grants.

If the same loader error occurs during seeding, run the seed bundle while the three password variables from the previous block are still set. Clear the variables with the last command after either seed method succeeds:

```zsh
./node_modules/.bin/esbuild prisma/seed.ts --bundle \
  --platform=node --packages=external --format=esm \
  --outfile=node_modules/.cache/gradpath/seed.mjs
SPRINT3_STUDENT_1_PASSWORD="$first" SPRINT3_STUDENT_2_PASSWORD="$second" \
  GRADPATH_PRODUCT_DEMO_PASSWORD="$product" node node_modules/.cache/gradpath/seed.mjs
unset first second product
```

Start the backend and frontend in separate terminals in the checkout.

```zsh
PORT=3002 npm run server:dev
```

```zsh
PROFILE_API_TARGET=http://127.0.0.1:3002 npm run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

Open [GradPath](http://127.0.0.1:5174/). If the Mac `tsx` loader returns `ECANCELED`, rebuild the backend after code changes and start Node directly:

```zsh
./node_modules/.bin/esbuild server/index.ts --bundle \
  --platform=node --packages=external --format=esm \
  --outfile=node_modules/.cache/gradpath/server.mjs
PORT=3002 node node_modules/.cache/gradpath/server.mjs
```

## Demo walkthrough

| Area | Where to go | What to demonstrate |
| --- | --- | --- |
| Accounts and profiles [#5](https://github.com/Group-12-Project/team-project-app/issues/5) | My Profile | Use `demo.student@example.invalid` or `second.student@example.invalid` with the original passwords. Use `prospective@gradpath.example.invalid`, `returning@gradpath.example.invalid`, or `alumni@gradpath.example.invalid` with the product persona password. Profile interests and goals are editable. History and institutional fields are labeled GradPath records. |
| Classes [#6](https://github.com/Group-12-Project/team-project-app/issues/6) | Classes | Search for security, select GP 6101 and GP 6401 to compare, then open either course. Catalog entries and published reviews are shown separately. |
| Ratings [#7](https://github.com/Group-12-Project/team-project-app/issues/7) | Course ratings, then Moderation | As the first demo student, review GP 6101. Sign out and sign in as `moderator@gradpath.example.invalid` with the product persona password to publish it. Browse the course again to see the updated average and count. |
| Planning [#9](https://github.com/Group-12-Project/team-project-app/issues/9) | Schedule | See current courses and the four requirement states. Add a GP 6201 section to an upcoming term. The summary updates immediately. Return after signing out to see the saved selection or remove it. |
| Advising [#12](https://github.com/Group-12-Project/team-project-app/issues/12) | Advising | Sign in as `advisor@gradpath.example.invalid` with the product persona password. Search, create a fictional record, then edit its preferred name or career goal. The event shows the advisor's name. `other-advisor@gradpath.example.invalid` has an ended assignment to the first demo student. |
| Recommendations [#10](https://github.com/Group-12-Project/team-project-app/issues/10) | Goals and recommendations | Add an academic goal about research methods and open the recommendation for GP 6301. Edit or remove the goal to refresh suggestions. |
| Skills [#17](https://github.com/Group-12-Project/team-project-app/issues/17) | Career Readiness | Filter to Security, expand Threat modeling, and open its linked resource. |
| Preferences | Preferences | Save an 08:00–12:30 preferred window and compare the GP 6201 sections in Schedule. Reload or sign back in to verify persistence. |

An advisor-created record starts pending. The advisor can maintain the record, and account credentials are provisioned separately. Publishing reviews is reserved for the moderator role. Completed and transferred courses qualify for a review. One current review per student and course can be edited, with edits returning to the moderation queue. Earlier duplicate rows are preserved as migration history.

Only recorded offerings are used in the planner and recommendation views. Suggested prerequisite sequences are planning guidance. The catalog fixtures, grades, profiles, and schedules are fictional.

## Verification

The existing [GitHub Actions workflow](../.github/workflows/sprint2-checks.yml) starts isolated PostgreSQL, verifies recovery and session boundaries, and runs Chromium at mobile width against the restricted runtime role. The product browser test covers the navigation and cross-account authorization checks in the walkthrough. See the current PR for results tied to its commit.


## Combined backend integration

Apply `scripts/sprint3-runtime-grants.sql` and
`scripts/full-app-runtime-grants.sql` after migrations. The integration retains
the #84 additive migration and adds a follow-up with the remaining product
fields. The #83-only migration is superseded. Use a fresh fictional database
if you previously applied the standalone #83 branch migration.

Run the API, recovery, Sprint 3 Chromium, and product Chromium suites together:

```sh
TMPDIR=/tmp POSTGRES_BIN=/path/to/postgresql/bin \
  SPRINT3_PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs \
  node --import tsx scripts/verify-profile-recovery.ts
```
