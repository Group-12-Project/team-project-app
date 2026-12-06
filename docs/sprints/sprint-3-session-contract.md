# Sprint 3 session and profile API

Browser calls use relative same-origin URLs. Vite already proxies `/api` to
the backend. Send cookies with requests (the same-origin fetch default).
Keep the session token out of JavaScript and browser storage.

| Request | Success |
| --- | --- |
| `POST /api/auth/sign-in` with JSON `{"email":"demo.student@example.invalid","password":"<provisioned password>"}` | 200 `{"authenticated":true}` and a session cookie |
| `GET /api/auth/session` | 200 `{"authenticated":true}` with a valid session, otherwise 200 `{"authenticated":false}` |
| `POST /api/auth/sign-out` with no body | 204 and clears the cookie. Repeating the request is safe. |
| `GET /api/profile`, `PATCH /api/profile` | Existing profile contract, scoped to the session |
| `GET /api/profile/history` | 200 `{"events":[{"id":"1","changedAt":"2026-12-06T17:00:00.000Z","changedFields":["preferredName"]}]}`, newest first, up to 100 events |

Sessions expire eight hours after sign-in. Cookies are HttpOnly and SameSite
Strict, with Secure in production. Profile and history return 401 with
`{"error":{"code":"AUTH_REQUIRED","message":"Sign in to continue."}}` for
missing, invalid, or expired sessions. On 401, clear displayed profile and
history and show sign-in. Invalid credentials return 401 `INVALID_CREDENTIALS`.
Malformed requests return 400 `INVALID_REQUEST`. Cross-site mutations return
403 `ORIGIN_FORBIDDEN`. Existing profile validation errors retain their shape.
Client-supplied profile selection parameters are rejected. Empty history is
`{"events":[]}`. History contains neither old nor new values.
