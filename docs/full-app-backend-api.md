# Role-aware sign-in API

Issue #5 sign-in slice, based on merged Sprint 3. Use relative
`/api` paths through Vite's existing proxy. The server sets an HttpOnly
session cookie. Keep the `X-GradPath-Edit-Context` response header from
sign-in or session status in tab memory and send it on mutations and
account-dependent reads. A replaced session returns `409 SESSION_CHANGED`.
Redirect to sign-in and clear account-specific state on session change.

| Request | Example success |
| --- | --- |
| `POST /api/auth/sign-in` with `{"email":"demo.student@example.invalid","password":"<private fixture password>"}` | `200 {"authenticated":true}` |
| `GET /api/auth/session` | `200 {"authenticated":true}` or `200 {"authenticated":false}` |
| `POST /api/auth/sign-out` | `204` |
| `GET /api/account` | `200 {"role":"student","studentStatus":"Current graduate student"}` or `{"role":"advisor","studentStatus":null}` |
| `GET/PATCH /api/profile`, `GET /api/profile/history` | Existing Sprint 3 student response shapes |

`401 INVALID_CREDENTIALS` covers invalid, inactive, and unprovisioned
accounts. Protected routes return `401 AUTH_REQUIRED` when signed out
and `403 FORBIDDEN` for the wrong role. Errors use
`{"error":{"code":"FORBIDDEN","message":"A student account is required."}}`.
Students and advisors are provisioned by the database operator. Store emails
normalized to lowercase and passwords as scrypt hashes. The two existing
fictional logins and their profile IDs are preserved. Student status comes
from the existing profile record. Accounts with no associated student profile
return `null` for this field. Advisors can sign in and load their account
metadata. The assigned-student API belongs to #12.

On Devin's Mac, the local restricted connection is in the ignored
`.codex-tmp/runtime.env`. Start the backend on port 33078 and point Vite
at it from a second terminal:

```sh
env -u DATABASE_URL DOTENV_CONFIG_PATH=.codex-tmp/runtime.env PORT=33078 npm run server:dev
PROFILE_API_TARGET=http://127.0.0.1:33078 npm run dev
```

After signing in in the app, run
`await fetch('/api/account').then(r => r.json())` in its browser console.
For the first fictional student, the result is
`{"role":"student","studentStatus":"Current graduate student"}`.

Disposable PostgreSQL verification provisions an extra student and an advisor,
checks advisor access denials and inactive account rejection, and confirms a
student profile edit and history persist after signing out and signing back in.
Run it via `node --import tsx scripts/verify-profile-recovery.ts` with the
PostgreSQL tools configured as described in the recovery guide.

For Mac setup, follow [the Sprint 3 backend guide](sprints/sprint-3-backend.md)
and run `npm run server:dev` using the restricted database URL. The guide
includes the esbuild fallback if the tsx watcher fails.

## Advisor student records

These routes use the same cookie and edit-context header. Advisors see only
assignments effective now whose end date is absent or in the future. Unassigned or ended records return
`404 NOT_FOUND` and students receive `403 FORBIDDEN`.

- `GET /api/advisor/students?q=Taylor` searches assigned ID, email, and name.
- `POST /api/advisor/students` with
  `{"fullName":"Taylor Example","email":"taylor@example.invalid","studentStatus":"Prospective student"}`
  creates and assigns a pending student record. An operator provisions login
  credentials separately.
- `GET /api/advisor/students/:id` returns academic information, course history,
  credits, saved plans, and change history with actor ID and role.
- `PATCH /api/advisor/students/:id` accepts preferred name, academic interests,
  career goal, and student status. An update and its advisor-attributed event
  commit together. Supplying protected fields returns an error.

Apply `scripts/full-app-runtime-grants.sql` after Sprint 3 grants using the
database owner connection.

## Course discovery and reviews

- `GET /api/courses?q=accessibility`, `GET /api/courses/:id`, and
  `GET /api/courses/compare?ids=1,2` return official catalog fields separately
  from community averages. Comparison accepts two to five distinct published
  courses. Each characteristic reports its own count. Missing averages are null.
- `GET /api/courses/:id/reviews` returns published reviews. Alumni indicators
  reflect recorded student status. Responses omit author account identifiers.
- `GET /api/courses/:id/my-review` returns the signed-in student's review or
  null. `PUT` creates or replaces their own review. A completed course in the
  student's GradPath course history is required. This is application eligibility,
  with no external verification claim. Ratings use integers from 1 to 5, from
  lowest to highest intensity for all five characteristics.

```json
{"rating":5,"workload":4,"difficulty":3,"reading":2,"testing":1,"groupWork":4,"text":"Useful practice with accessibility testing.","publish":true}
```

The existing `publish: true` flag submits the review to the moderator queue.
Missing or false saves a private draft. Only an admin can approve publication.
Updates create a new revision and require approval again. Older ratings
without characteristic values contribute to overall averages only.
Both API paths read and write the same review rows.

## Profiles, planning and guidance

| Route | Method and payload |
| --- | --- |
| `/api/student/profile` | GET or PATCH with the existing editable fields. Academic fields can be null. History includes stored status and credit values. |
| `/api/advisor/profile` | GET or PATCH with `{"fullName":"Taylor Advisor"}`. |
| `/api/planner` | GET for program requirements by state, progress credits, in-progress course records, and saved plans. |
| `/api/planner/offerings?termId=1` | GET for published sections and their available meeting times. |
| `/api/planner/plans/:termId` | PUT with `{"name":"Fall schedule","offeringIds":["3","4"]}` to replace the term plan. DELETE removes the signed-in student's plan for that term. |
| `/api/preferences` | GET or PUT with `{"preferredStart":"18:00","preferredEnd":"21:00","windows":[{"weekday":2,"start":"18:30","end":"20:30","type":"preferred_class"}]}`. PUT replaces preferences. Window types are `preferred_class`, `work`, and `unavailable`. |
| `/api/goals` | GET or PATCH with `{"academicGoal":"Study accessibility","specializationGoal":"Accessible software","careerGoal":null}`. Null clears a goal. |
| `/api/recommendations` | GET for eligible courses and reasons based on goals, interests, completed/in-progress courses, prerequisites, and remaining program requirements. |
| `/api/skills?q=interface&category=software%20engineering` | GET for searchable skills and published resources. GET `/api/skills/:id` retrieves one skill. |

Term offering IDs and advisor student IDs are decimal strings. Writes use
the session cookie and edit-context header. A stale context or duplicate
selection returns 409, forbidden role or review eligibility returns 403,
and field validation returns 422 with `error.fields`. All course and planning
data is GradPath planning information. Current schedule entries come from
recorded in-progress courses, with term context when available.

## Mac verification

1. From the checkout, use the local owner environment to run
   `npm run db:generate` and `npm run db:migrate`. Apply
   `scripts/sprint3-runtime-grants.sql` and `scripts/full-app-runtime-grants.sql`
   using the local schema owner. Keep migration and runtime settings distinct.
2. With the owner environment, run `GRADPATH_FULL_APP_FIXTURES=true npm run db:seed`
   for fictional catalog data. To provision `demo.advisor@example.invalid`,
   also supply a private `GRADPATH_FULL_APP_ADVISOR_PASSWORD` (12–256 characters).
   The fixture advisor is assigned the two demo students where assignments
   do not already exist.
3. Start the server with the restricted connection on port 33078 and check
   `curl -fsS http://127.0.0.1:33078/health/db`.
4. Run the disposable full HTTP and backup/restore check:

   ```sh
   TMPDIR=/tmp POSTGRES_BIN=/private/tmp/gradpath-recovery-tools/combined-bin \
     node --import tsx scripts/verify-profile-recovery.ts
   ```

   On another Mac, set `POSTGRES_BIN` to its PostgreSQL 17 bin directory.
   The recovery suite applies both grants files to its test database.
   Set `SPRINT3_PLAYWRIGHT_MODULE` to a Playwright installation's `index.mjs`
   to include the Chromium session and stale-tab checks.

The connected UI uses `/api/product/*` response shapes described in the
[product demo guide](product-demo.md). Both interfaces use the same role and
session checks, advisor assignments and writes, review store, saved plans
and preferences, and skills catalog. Primary academic and specialization
goals saved through `/api/goals` also appear in the product goal list. The
product UI can add additional goals and both recommendation paths consider
them. The existing career-goal field remains part of the student profile.
