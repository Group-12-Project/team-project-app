# Sprint 3 verification record

Checked December 9, 2026. Application code is merged in [PR #85](https://github.com/Group-12-Project/team-project-app/pull/85) at [62dea86](https://github.com/Group-12-Project/team-project-app/commit/62dea86d1c7f462a823ef204c385cb15a0ccd2a5). The verified integration head was [4f301bf](https://github.com/Group-12-Project/team-project-app/commit/4f301bf0def8cc1ec99e97bff7dcc01bd2fa7942). Documentation closeout changes do not alter that application code.

## Reproducible automated evidence

[GitHub Actions run 48357613002](https://github.com/Group-12-Project/team-project-app/actions/runs/48357613002) succeeded on the integration head. The final merge preserves its application files.

| Check | Recorded result |
| --- | --- |
| Dependency installation and Prisma generation | Passed |
| ESLint | Passed with the configured zero-warning threshold |
| Vitest | 14 files, 110 tests passed |
| Server TypeScript check | Passed |
| Prisma schema validation | Passed |
| Existing isolated PostgreSQL API regression | Passed, including restart persistence and transactional behavior |
| Recovery and restricted-role drill | Passed with disposable PostgreSQL |
| Full-app HTTP suite | Passed for advising, profiles/personas, catalog, reviews, planning, preferences, goals, recommendations, and skills |
| Sprint 3 Chromium | Passed keyboard use, responsive layouts, history, session loss, account switching, and cross-tab stale-save rejection |
| Product Chromium | Passed roles, advising, isolation, review publication, comparisons, saved plans/preferences, goals, recommendations, and the skills resource |
| Production build and tracked-artifact check | Passed |

Selected log excerpts are from the hosted run, with UTC timestamps.

```text
2026-12-09T17:07:52Z Tests 110 passed (110)
2026-12-09T17:08:29Z Recovery drill passed: edited profile, second account, and change history restored through the API. Unsafe targets and old sessions were rejected.
2026-12-09T17:08:34Z Full-app HTTP checks passed: advising, personas, catalog, reviews, planning, preferences, goals, recommendations, and skills.
2026-12-09T17:08:37Z Chromium Sprint 3 checks passed, including cross-tab stale-save rejection with both profiles and histories unchanged.
2026-12-09T17:08:43Z GradPath product browser checks passed.
```

## Story acceptance matrix

| Story | New Sprint 3 behavior and negative checks | Evidence |
| --- | --- | --- |
| [#63](https://github.com/Group-12-Project/team-project-app/issues/63) | Signed-out rejection, two distinct accounts, password verification, session expiry/revocation, ownership, protected fields, origin defense, stale editors and sign-out, keyboard/narrow UI | [Session implementation](https://github.com/Group-12-Project/team-project-app/blob/62dea86d1c7f462a823ef204c385cb15a0ccd2a5/server/auth/session.ts), [HTTP checks](https://github.com/Group-12-Project/team-project-app/blob/62dea86d1c7f462a823ef204c385cb15a0ccd2a5/scripts/verify-sprint3.ts), [browser regression](https://github.com/Group-12-Project/team-project-app/blob/62dea86d1c7f462a823ef204c385cb15a0ccd2a5/scripts/verify-sprint3-browser.mjs), CI above |
| [#64](https://github.com/Group-12-Project/team-project-app/issues/64) | Server-generated actor/profile/time/changed-field events, no-op suppression, rollback on event failure, bounded own-account history, empty/error/retry behavior, save-to-history in browser | [Repository](https://github.com/Group-12-Project/team-project-app/blob/62dea86d1c7f462a823ef204c385cb15a0ccd2a5/server/profile/repository.ts), [profile UI](https://github.com/Group-12-Project/team-project-app/blob/62dea86d1c7f462a823ef204c385cb15a0ccd2a5/src/pages/ProfilePage.jsx), HTTP/browser checks above |
| [#65](https://github.com/Group-12-Project/team-project-app/issues/65) | Non-seed edit, interests and history restored into a separate database, second-account isolation, safe-target and corrupt-input refusal, old sessions excluded | [Recovery implementation](https://github.com/Group-12-Project/team-project-app/blob/62dea86d1c7f462a823ef204c385cb15a0ccd2a5/scripts/profile-recovery.mjs), [isolated drill](https://github.com/Group-12-Project/team-project-app/blob/62dea86d1c7f462a823ef204c385cb15a0ccd2a5/scripts/verify-profile-recovery.ts), [operator guide](sprint-3-recovery.md) |

Run locally with the configured disposable database:
```sh
npm ci
npm run db:generate
npm run lint
npm test
npm run typecheck:server
npx prisma validate
npm run test:database
npm run build
```

The full PostgreSQL/recovery/browser run is configured in [.github/workflows/sprint2-checks.yml](https://github.com/Group-12-Project/team-project-app/blob/62dea86d1c7f462a823ef204c385cb15a0ccd2a5/.github/workflows/sprint2-checks.yml). Its historical name remains Sprint 2 verification. It executes the current Sprint 3 and product checks. Supply a PostgreSQL binary directory and a Playwright module as shown in [product demo setup](../product-demo.md) to run the complete recovery harness.

## Human reports and platform scope

John relayed Devin's macOS recovery report. Codex-assisted execution on Devin's Mac passed restore, isolation, invalid-target, session rejection, and cleanup checks. Devin's own separate terminal recheck was described as planned, and is not represented as completed here.

John subsequently relayed that Devin's integration passed the HTTP and product-browser suites together on disposable PostgreSQL. The hosted CI run independently records those suites passing.

John's Windows practice copy started at the merged application SHA using a separate fictional database and restricted runtime role. HTTP checks confirmed advisor and moderation access. Browser automation was unavailable in the session, so this is API/startup evidence. The portable Windows startup helper was fixed in Nick's #82. Native Windows archive permission checks remain a documented recovery limitation.

John supplied [DemoGroup12.mp4](https://drive.google.com/file/d/1c1Wn1281mupYn5YuekTxxnE6qNWaVvlr/view?usp=sharing). An unauthenticated partial HTTP read returned video/mp4, and MP4 metadata gives 469.48 seconds (7 minutes 49.48 seconds), within the required 5–10 minutes. The recording's narration, scenario coverage, and all-member participation were not inspected in this metadata check.

## Defects and limitations

| Item | Outcome |
| --- | --- |
| Cross-tab save and sign-out could adopt another tab's session | Fixed by #80/#81 and included in #85. API and Chromium regressions pass. |
| Integration duplicated skill and review fields and write logic | Reconciled in #85. Both API contracts use the integrated data and moderation rules. |
| First #85 CI failed an ended-assignment assertion | The test used the current fractional second in a timestamp(0) column. Closeout fixed the fixture to a clearly past timestamp in 4f301bf. Both denial assertions remain, and CI passed. |
| Reported missing review-writing action on the hosted site | John reports viewing works and the writing action is absent. Published JavaScript contains the form and eligibility guard. The previously supplied Nick demo password returned HTTP 401 during a diagnostic attempt. Current account eligibility and live UI behavior were not verified. Track in [#86](https://github.com/Group-12-Project/team-project-app/issues/86) as deployment acceptance follow-up, and do not claim resolution. |
| Hosted permissions, provisioning, retention and live revision | Require the environment operator's evidence. CI uses disposable fixtures and cannot establish these settings. |

No live review was submitted or changed by this closeout review.
