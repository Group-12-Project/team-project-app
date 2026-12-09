# Full-app backend API for Ian

Branch `feature/full-app-backend`, based on merged Sprint 3. Use relative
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
fictional logins and their profile IDs are preserved.

For Mac setup, follow [the Sprint 3 backend guide](sprints/sprint-3-backend.md)
and run `npm run server:dev` using the restricted database URL. The guide
includes the esbuild fallback if the tsx watcher fails.
