# GradPath Sprint 3 report

December 8, 2026. This report records the review candidate and evidence available at the end of the checked period. See the [McCumber's Cube analysis](sprint-3-security-analysis.md), [data governance procedures](sprint-3-data-governance.md), [review and acceptance record](sprint-3-acceptance.md), [Sprint 3 status board](https://github.com/orgs/Group-12-Project/projects/1/views/6), and [burndown data](sprint-3-burndown.csv).

## Implementation and acceptance evidence

| Story | Work demonstrated | State |
| --- | --- | --- |
| [#63](https://github.com/Group-12-Project/team-project-app/issues/63) Sign in and access your own profile | The API rejects signed-out or expired sessions and derives account ownership on the server. Chromium used keyboard sign-in and sign-out, switched accounts, reloaded, and handled session loss while editing. | HOLD MERGE: Devin found an A draft could change B after a cross-tab account switch. Verify the regression in fix PR #80 and review the fixed candidate. |
| [#64](https://github.com/Group-12-Project/team-project-app/issues/64) View profile change history | Successful edits create scoped history. Chromium saved an edit and checked its field label in history. The isolated API suite verified cross-account isolation and rollback if the event write fails. | HOLD MERGE: Devin found an A draft could change B after a cross-tab account switch. Verify the regression in fix PR #80 and review the fixed candidate. |
| [#65](https://github.com/Group-12-Project/team-project-app/issues/65) Back up and recover student profiles | The restore drill recovered a saved edit, related interests, and history. The other profile remained independent. The drill checked forbidden targets, missing and corrupt archives, and omission of old sessions. | Independent restore/cleanup reported complete by Devin on macOS arm64, PostgreSQL 17.12, Node 24.22.2. Final application acceptance is still blocked by the cross-tab defect. |

Reviewed integration candidate [2997502](https://github.com/Group-12-Project/team-project-app/commit/29975026fc050b75133d7d747b8d6b1007df040e). On December 8 [GitHub Actions](https://github.com/Group-12-Project/team-project-app/actions/runs/48186665727) passed 99 tests, lint, server type checking, Prisma validation, the existing PostgreSQL regression tests, the new isolated recovery and restricted-role checks, the production build, and the tracked-artifact check. Chromium covered keyboard use, 375-pixel and 1280-pixel viewport widths, saving to history, session loss, account switching, and reload. The suite used disposable fictional data. These results establish automated checks on that SHA; they did not cover the cross-tab defect Devin later reported. His independent restore passed; the application merge remains on hold pending the fix regression and team acceptance.

## Engineering decisions and challenges

- Use a verified server-side session to select the profile and treat session loss as a reason to clear the profile, history, and drafts. This also protects the UI from late responses belonging to a prior session.
- Write history in the same transaction as the edit. The event contains field names and timestamps, so the user can see when changes happened while field values stay in the profile.
- Restore a snapshot into a fresh database as one transaction. The drill compares stored edits and ties history to the right account. Active sessions are excluded.
- Chromium exposed that the development proxy rewrote the Host used by the server’s origin check. [The proxy fix](https://github.com/Group-12-Project/team-project-app/commit/565a110dc618c1bfba2dc9e2f25b14f98a874bbc) preserves the browser-facing Host. The test harness also changed to let the API continue serving requests while Chromium runs.

## Sprint backlog and ownership

An earlier December 8 [Status Board](https://github.com/orgs/Group-12-Project/projects/1/views/6) snapshot recorded 12 Todo, 0 In Progress, and 0 Done. At 7:42 p.m. EST that day, John's assigned #72 moved to In Progress for the documentation and review preparation in [draft PR #79](https://github.com/Group-12-Project/team-project-app/pull/79). The implementation status column below reflects commits and tests. The issue grouping still uses the `sprint-3-proposed` label. The open-issue chart remains separate from Project lane status.

| Issues | Priority and coordination from the team’s proposed work split | Evidence or remaining work |
| --- | --- | --- |
| [#63](https://github.com/Group-12-Project/team-project-app/issues/63), [#67](https://github.com/Group-12-Project/team-project-app/issues/67) | High · Devin, backend | Session and account checks passed. Review and integration remain. |
| [#68](https://github.com/Group-12-Project/team-project-app/issues/68) | High · Nick, proposed frontend owner | Working UI in [PR #77](https://github.com/Group-12-Project/team-project-app/pull/77). Confirm Nick’s review and contribution evidence separately. |
| [#64](https://github.com/Group-12-Project/team-project-app/issues/64), [#69](https://github.com/Group-12-Project/team-project-app/issues/69) | Medium · Devin, event storage, and Nick, proposed frontend owner | API, transaction, and UI checks passed. Review and confirm retention under [#70](https://github.com/Group-12-Project/team-project-app/issues/70). |
| [#65](https://github.com/Group-12-Project/team-project-app/issues/65), [#71](https://github.com/Group-12-Project/team-project-app/issues/71) | High · Ian, recovery and verification | [PR #76](https://github.com/Group-12-Project/team-project-app/pull/76) and [PR #77](https://github.com/Group-12-Project/team-project-app/pull/77). Devin reports the independent restore and cleanup passed; rerun application regressions after the cross-tab fix. |
| [#66](https://github.com/Group-12-Project/team-project-app/issues/66), [#70](https://github.com/Group-12-Project/team-project-app/issues/70) | High · John for analysis and governance with Devin | Analysis and procedures are drafted. Confirm team review, shared-environment grants, and retention decisions. |
| [#72](https://github.com/Group-12-Project/team-project-app/issues/72), [#73](https://github.com/Group-12-Project/team-project-app/issues/73) | High · John, tracking and release coordination | Burndown and recorded evidence are prepared. Board transitions, team-confirmed Scrum roles and standup evidence, R4, and presentation are pending. |
| [#74](https://github.com/Group-12-Project/team-project-app/issues/74) | Medium · Deferred candidate | Request limits and throttling remain proposed backlog work. |

## Actual issue-count burndown

The series below uses the [Project Insights Open count](https://github.com/orgs/Group-12-Project/projects/1/insights) with `is:issue label:sprint-3-proposed`. It counts the 12 tracked issues, including the deferred proposal and both story and task issues, as one item each. The history shows 12 open issues each day. A December 8 check of those issues found all were created November 24, all remain open, and their retrieved issue-event histories contain no closure or reopening events. This supports the open-issue counts; it does not reconstruct Project lane history or historical label membership.

This chart measures open proposal issues, not remaining story points or implementation effort. Parent stories and supporting tasks are both included, so do not add their sizes as separate effort. Numerical effort history cannot be reconstructed from these counts. The implementation and acceptance tables document code progress; retain the actual chart rather than inventing earlier completions or estimates.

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
| December 8 | John (`johnmi-works`), with Codex assistance, expanded the security review into [data governance procedures](sprint-3-data-governance.md), checked issue-state history and the exact integration CI reference, and prepared the [acceptance and release record](sprint-3-acceptance.md). Team decisions and personal demonstrations remain explicitly pending. |

Nick (`nwhitton-hash`) was the proposed frontend owner. John reports Nick is working and has reported a push; a Sprint 3 branch/PR for that work was not visible in the inspected shared repository at this checkpoint. Obtain the actual link and compare it with #77 before accepting the frontend and finalizing contribution credit. This observation does not establish that Nick has no work elsewhere.

Ian's follow-up, relayed by John on December 8, reports successful AI-assisted macOS startup/sign-in on application code at `2997502` using an esbuild-bundled backend. Both fictional accounts loaded separate profiles through Vite, a wrong password was rejected, and sign-out revoked the session. This supersedes the earlier blocked-sign-in report. The exact esbuild/Node workaround is documented in the backend guide; the default `tsx` startup path is not established as fixed. Ian also reviewed PR #79 and agreed the independent restore operator should control the archive and confirm cleanup; retention decisions remained open at that point. Devin’s later drill report is recorded below.

Devin subsequently reported completing backend review and an independent restore on macOS arm64 with PostgreSQL 17.12 and Node 24.22.2. The drill restored edited name, interests, and history, preserved the second account and empty history, rejected old sessions and unsafe targets, and cleaned up its disposable cluster/archives. His separate two-tab test found a high-priority stale-save integrity defect in `2997502`. [Fix PR #80](https://github.com/Group-12-Project/team-project-app/pull/80) must be verified and reviewed before #78 is accepted. His governance review supports the proposed access/custody separation while leaving environment owners/operators and retention/session cleanup decisions open.

These are asynchronous progress and review reports. They do not record standup attendance, independent execution by John, or whole-team approval. Team-confirmed Scrum roles, actual standup records, and all-member acceptance/presentation remain open in the [acceptance record](sprint-3-acceptance.md).

## Reflection and next steps

The existing backend contract let storage and frontend work progress independently. The disposable database and browser checks caught failures that unit tests alone missed. The project board lagged the repository evidence throughout this period. Update the board during implementation and review and link each transition to its evidence as it happens.

1. Review and merge the integrated candidate into `main`, preserving the original commit authors. Record the final SHA and checks.
2. Preserve Devin’s independent restore/cleanup result; record remaining board transitions, role confirmations, governance decisions, and final review.
3. Confirm the instructor’s submission format. Complete the [R4 submission draft](r4-submission-draft.txt), release the accepted SHA, and record the actual team demonstration and submission.
4. Review hosted grants and data-retention decisions under [#70](https://github.com/Group-12-Project/team-project-app/issues/70). Prioritize request bounds and sign-in rate controls under [#74](https://github.com/Group-12-Project/team-project-app/issues/74).

AI assistance contributed to implementation, testing, and documentation. The evidence above distinguishes GitHub-recorded activity from team actions still to be confirmed.
