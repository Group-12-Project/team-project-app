# GradPath Sprint 3 report

December 8, 2026. This report records the review candidate and evidence available at the end of the checked period. See the [McCumber’s Cube analysis and data handling procedures](sprint-3-security-analysis.md), [Sprint 3 status board](https://github.com/orgs/Group-12-Project/projects/1/views/6), and [burndown data](sprint-3-burndown.csv).

## Implementation and acceptance evidence

| Story | Work demonstrated | State |
| --- | --- | --- |
| [#63](https://github.com/Group-12-Project/team-project-app/issues/63) Sign in and access your own profile | The API rejects signed-out or expired sessions and derives account ownership on the server. Chromium used keyboard sign-in and sign-out, switched accounts, reloaded, and handled session loss while editing. | Verified in CI on the integration candidate. Team acceptance pending. |
| [#64](https://github.com/Group-12-Project/team-project-app/issues/64) View profile change history | Successful edits create scoped history. Chromium saved an edit and checked its field label in history. The isolated API suite verified cross-account isolation and rollback if the event write fails. | Verified in CI on the integration candidate. Team acceptance pending. |
| [#65](https://github.com/Group-12-Project/team-project-app/issues/65) Back up and recover student profiles | The restore drill recovered a saved edit, related interests, and history. The other profile remained independent. The drill checked forbidden targets, missing and corrupt archives, and omission of old sessions. | Verified by the automated drill. Independent teammate restore demonstration pending. |

Reviewed code candidate [565a110](https://github.com/Group-12-Project/team-project-app/commit/565a110dc618c1bfba2dc9e2f25b14f98a874bbc). On December 8 [GitHub Actions](https://github.com/Group-12-Project/team-project-app/actions/runs/48184850273) passed 99 tests, lint, server type checking, Prisma validation, the existing PostgreSQL regression tests, the new isolated recovery and restricted-role checks, the production build, and the tracked-artifact check. Chromium covered keyboard use, 375-pixel and 1280-pixel viewport widths, saving to history, session loss, account switching, and reload. The suite used disposable fictional data.

## Engineering decisions and challenges

- Use a verified server-side session to select the profile and treat session loss as a reason to clear the profile, history, and drafts. This also protects the UI from late responses belonging to a prior session.
- Write history in the same transaction as the edit. The event contains field names and timestamps, so the user can see when changes happened while field values stay in the profile.
- Restore a snapshot into a fresh database as one transaction. The drill compares stored edits and ties history to the right account. Active sessions are excluded.
- Chromium exposed that the development proxy rewrote the Host used by the server’s origin check. [The proxy fix](https://github.com/Group-12-Project/team-project-app/commit/565a110dc618c1bfba2dc9e2f25b14f98a874bbc) preserves the browser-facing Host. The test harness also changed to let the API continue serving requests while Chromium runs.

## Sprint backlog and ownership

The [Status Board](https://github.com/orgs/Group-12-Project/projects/1/views/6) recorded 12 Todo, 0 In Progress, and 0 Done on December 8. The implementation status column below reflects commits and tests. The board still uses the `sprint-3-proposed` label.

| Issues | Priority and coordination from the team’s proposed work split | Evidence or remaining work |
| --- | --- | --- |
| [#63](https://github.com/Group-12-Project/team-project-app/issues/63), [#67](https://github.com/Group-12-Project/team-project-app/issues/67) | High · Devin, backend | Session and account checks passed. Review and integration remain. |
| [#68](https://github.com/Group-12-Project/team-project-app/issues/68) | High · Nick, proposed frontend owner | Working UI in [PR #77](https://github.com/Group-12-Project/team-project-app/pull/77). Confirm Nick’s review and contribution evidence separately. |
| [#64](https://github.com/Group-12-Project/team-project-app/issues/64), [#69](https://github.com/Group-12-Project/team-project-app/issues/69) | Medium · Devin, event storage, and Nick, proposed frontend owner | API, transaction, and UI checks passed. Review and confirm retention under [#70](https://github.com/Group-12-Project/team-project-app/issues/70). |
| [#65](https://github.com/Group-12-Project/team-project-app/issues/65), [#71](https://github.com/Group-12-Project/team-project-app/issues/71) | High · Ian, recovery and verification | [PR #76](https://github.com/Group-12-Project/team-project-app/pull/76) and [PR #77](https://github.com/Group-12-Project/team-project-app/pull/77). Independent teammate restore demonstration still needed. |
| [#66](https://github.com/Group-12-Project/team-project-app/issues/66), [#70](https://github.com/Group-12-Project/team-project-app/issues/70) | High · John for analysis and governance with Devin | Analysis and procedures are drafted. Confirm team review, shared-environment grants, and retention decisions. |
| [#72](https://github.com/Group-12-Project/team-project-app/issues/72), [#73](https://github.com/Group-12-Project/team-project-app/issues/73) | High · John, tracking and release coordination | Burndown and recorded evidence are prepared. Board transitions, team-confirmed Scrum roles and standup evidence, R4, and presentation are pending. |
| [#74](https://github.com/Group-12-Project/team-project-app/issues/74) | Medium · Deferred candidate | Request limits and throttling remain proposed backlog work. |

## Actual issue-count burndown

The series below uses the [Project Insights Open count](https://github.com/orgs/Group-12-Project/projects/1/insights) with `is:issue label:sprint-3-proposed`. It counts the 12 tracked issues, including the deferred proposal and both story and task issues, as one item each. This is a board measure with no story points. The history shows 12 open issues each day. Code progress is visible in the timeline and PRs below.

```mermaid
xychart-beta
    title "Sprint 3 open issues, Nov 24 to Dec 8"
    x-axis ["Nov 24", "25", "26", "27", "28", "29", "30", "Dec 1", "2", "3", "4", "5", "6", "7", "8"]
    y-axis "Open issues" 0 --> 13
    line [12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12]
```

## Contributions and timeline

| Date | Recorded contribution |
| --- | --- |
| November 24 | John (`johnmi-works`) created the Sprint 3 issue set and coordinated board tracking. GitHub project automation recorded the issues’ initial entries. See [the issue tracker](https://github.com/Group-12-Project/team-project-app/issues?q=label%3Asprint-3-proposed) and [#72](https://github.com/Group-12-Project/team-project-app/issues/72). |
| December 6 | Devin (`dsehgal-projects`) committed the session and history backend, migration, runtime grants, and verification. See [ba96364](https://github.com/Group-12-Project/team-project-app/commit/ba9636445ea83c64ae3cb18d601f4009fc62ba1f). |
| December 8 | Ian (`Ian-Peterson`) published the recovery and browser efforts and resolved CI and proxy integration issues. See [85edb21](https://github.com/Group-12-Project/team-project-app/commit/85edb2125c3d2189d4d2017e32a512587fc6e971), [PR #77](https://github.com/Group-12-Project/team-project-app/pull/77), and [CI](https://github.com/Group-12-Project/team-project-app/actions/runs/48184850273). |

Nick (`nwhitton-hash`) was the proposed frontend owner. A Sprint 3 commit or independent review by Nick was not visible in this candidate history. Team-confirmed Scrum roles, fuller standup records, and all-member acceptance and presentation ground the remaining contribution evidence.

## Reflection and next steps

The existing backend contract let storage and frontend work progress independently. The disposable database and browser checks caught failures that unit tests alone missed. The project board lagged the repository evidence throughout this period. Update the board during implementation and review and link each transition to its evidence as it happens.

1. Review and merge the integrated candidate into `main`, preserving the original commit authors. Record the final SHA and checks.
2. Record an independent teammate restore, board transitions, role confirmation, and the team’s final review.
3. Confirm the instructor’s submission format. Complete the [R4 submission draft](r4-submission-draft.txt), release the accepted SHA, and record the actual team demonstration and submission.
4. Review hosted grants and data-retention decisions under [#70](https://github.com/Group-12-Project/team-project-app/issues/70). Prioritize request bounds and sign-in rate controls under [#74](https://github.com/Group-12-Project/team-project-app/issues/74).

AI assistance contributed to implementation, testing, and documentation. The evidence above distinguishes GitHub-recorded activity from team actions still to be confirmed.
