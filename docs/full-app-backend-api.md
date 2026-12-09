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
assignments effective now with no end date. Unassigned or ended records return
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
