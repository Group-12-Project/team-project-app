# Sprint 3 sign-in and profile history

This change delivers the browser portion of [#63](https://github.com/Group-12-Project/team-project-app/issues/63) and [#64](https://github.com/Group-12-Project/team-project-app/issues/64), including [#68](https://github.com/Group-12-Project/team-project-app/issues/68). The backend comes from Devin's Sprint 3 branch. The browser checks contribute evidence to [#71](https://github.com/Group-12-Project/team-project-app/issues/71).

## Demo

1. Follow the [backend setup](sprint-3-backend.md) to provision two fictional accounts and start the API and frontend. Pass passwords privately.
2. Open My Profile. Sign in with the first account. Confirm its profile is visible.
3. Edit the preferred name. Save and verify the newest history entry lists Preferred name and a timestamp. The history shows field labels and timestamps.
4. Sign out, then sign in with the second account. Verify that its profile and history are independent of the first account.
5. To demonstrate a lost session, clear the session cookie while editing and try to save. The sign-in screen replaces the edit form and its draft.

## Engineering decisions

- Check the server session before loading protected information. Use the existing same-origin API and HttpOnly session cookie. The browser stores neither credentials nor session tokens in Web Storage.
- On sign-out or a protected HTTP 401, discard the rendered profile and drafts and abort requests for that session. Ignore any old response that still arrives. If the sign-out response cannot be confirmed, show a retry and keep profile information hidden.
- Fetch history only for the signed-in profile. Refresh from the server when a confirmed save changes the profile. Keep the existing profile view usable when only the history request fails.

## Verification

Run `npm test` for sign-in failure and recovery, keyboard submission, history refresh and retry, session loss during a save, account switching, and stale responses. The GitHub Actions job also runs a Chromium check using two fictional accounts and the disposable PostgreSQL cluster from the recovery drill. The browser check covers keyboard sign-in and sign-out, viewport widths of 375 and 1280 pixels, save-to-history, session loss, account switching, and reload. Results are recorded in GitHub Actions. Team review and presentation evidence are tracked separately.

AI assistance was used for the UI, tests, and documentation.

## Cross-tab save regression

Devin reported that application code at `2997502` accepted a student A draft
after another tab signed in as student B, changing B's profile and history.
The fix captures the session's edit context at sign-in/session check and sends
it on profile/history reads and saves. The backend rejects stale or missing
save contexts before any write. The stale tab clears its draft and returns to
sign-in without signing out the other tab's current session.

The Chromium regression opens an editor for A, switches the shared cookie to B
in another tab, attempts the A save, and requires `409 SESSION_CHANGED`. It then
compares both profiles and both histories with their pre-save values. The HTTP
suite also covers missing contexts and replacement sessions for the same user.
Run the updated isolated verification on the fix candidate before lifting the
merge hold. Results on the original `2997502` alone do not verify this fix.
