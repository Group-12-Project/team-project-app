# Sprint 3 review and release acceptance

December 8, 2026 checkpoint for John's coordination of [#66](https://github.com/Group-12-Project/team-project-app/issues/66), [#70](https://github.com/Group-12-Project/team-project-app/issues/70), [#72](https://github.com/Group-12-Project/team-project-app/issues/72), and [#73](https://github.com/Group-12-Project/team-project-app/issues/73). This record distinguishes automated verification, individual reports, and team acceptance.

## Candidate and automated evidence

The integration candidate is [PR #78 at 2997502](https://github.com/Group-12-Project/team-project-app/commit/29975026fc050b75133d7d747b8d6b1007df040e). Its [GitHub Actions run](https://github.com/Group-12-Project/team-project-app/actions/runs/48186665727) completed successfully on that exact commit. The PR reports 99 tests; the successful CI job includes lint, tests, server type checking, Prisma validation, PostgreSQL regression, recovery/restricted-role verification, and the build. The recovery harness invokes Chromium in the configured CI job.

Code evidence includes Devin's backend in [#75](https://github.com/Group-12-Project/team-project-app/pull/75), Ian's recovery in [#76](https://github.com/Group-12-Project/team-project-app/pull/76), and Ian's frontend in [#77](https://github.com/Group-12-Project/team-project-app/pull/77). Check Nick's branch/PR before finalizing frontend integration and the contribution record.

## Individual review status

| Check | Available evidence | Remaining result |
| --- | --- | --- |
| Backend integration | Automated CI passed; Devin's source contribution is linked above. | Devin records the candidate checked, sign-in/out and profile/history ownership results, and any fixes. |
| Frontend reconciliation | Ian's frontend is in #77. John reports that Nick is working on his changes. | Obtain Nick's actual branch/PR, compare it with #77, preserve needed changes, and record frontend review on the accepted candidate. |
| Independent recovery | The automated PostgreSQL restore drill passed. | A teammate other than Ian runs the recovery procedure and records restored edits/history, account isolation, rejected old sessions, errors, and cleanup. |
| Local startup | John relayed Ian's report that the frontend loaded on macOS while backend startup failed; Ian supplied setup steps and reported a workaround. | An actual successful local backend/sign-in result or a documented error/fix. Setup instructions alone do not establish success. |
| Security and governance | Candidate analysis and [operating procedures](sprint-3-data-governance.md) are prepared with Codex assistance. | John and teammates review findings and record responsible roles, retention/cleanup decisions, and any environment limitations. |

The communication entries above are user-relayed progress reports, not standup minutes, independent execution by John, or teammate approvals. John uses Windows without WSL at this checkpoint. Native Windows recovery is unsupported by the current Unix permission checks; a separate teammate can perform that check on macOS/Linux. This limitation does not block John's documentation and coordination work.

## Verification reply format

Each reviewer supplies the following after their check:

```text
Reviewer and date:
Branch/PR and full commit SHA:
OS and relevant runtime/database versions:
Checks performed:
Expected and actual results:
Errors or fixes needed:
Restore cleanup result, if applicable:
Recommendation: ready for acceptance / fixes needed
```

For independent recovery, record the edited fictional field and interests, its restored history, second-account isolation, and rejection of old sessions. Share sanitized outcomes rather than credentials or archives. Follow [the recovery procedure](sprint-3-recovery.md).

## Scrum evidence for issue 72

The 12 issues currently labeled `sprint-3-proposed` were created November 24 and remain open. Their retrieved issue-event histories contain no closure/reopening transitions through this checkpoint. This independently supports the flat open-issue count in the [report](sprint-3-report.md); it does not independently establish historical Project lane changes or remaining engineering effort.

Only #72 is assigned to John among his four coordination issues. #65 and #71 are assigned to Ian at this checkpoint. Suggested responsibilities in other issues remain proposals until the team confirms them.

At 7:42 p.m. EST on December 8 (`2026-12-09T00:42:52Z`), John's assigned #72 moved from Todo to In Progress in the existing Project Status field. The work is the documentation/review preparation in [draft PR #79](https://github.com/Group-12-Project/team-project-app/pull/79). This is a present-time transition; no earlier activity or completion was backdated.

- [ ] Confirm selected scope, sprint dates, sizes/estimates, owners, reviewers, and dependencies.
- [ ] Confirm the team's actual Scrum roles and update the README accurately.
- [ ] Record real asynchronous updates or meetings with their actual dates, participants, progress, next work, and blockers. Do not label relayed messages as a meeting that did not occur.
- [ ] Update the Project lanes using present review evidence. Preserve historical timestamps; do not invent earlier transitions or estimates.
- [ ] Review engineering decisions, feedback, reflection, and next steps in the report. Keep the count of proposal issues distinct from an effort burndown.

## Final release and submission for issue 73

- [ ] Reconcile Nick's pushed work and record each person's meaningful contribution.
- [ ] Resolve reported defects and complete team reviews and the independent restore check.
- [ ] Accept the final integration candidate and record its full SHA and passing checks. Recheck when code changes.
- [ ] Confirm the instructor's submission example and finalize the [submission text](r4-submission-draft.txt) with only delivered story issues and accessible evidence links.
- [ ] Publish tag exactly `R4` and release named exactly `R4` on the accepted commit, with scope, verification, and limitations.
- [ ] Record all four members' actual presentation participation and demonstrate each delivered story.
- [ ] Check course-staff access and record actual submission separately from GitHub publication.

Keep issues open until their remaining acceptance criteria have evidence. This document records no merge, release, course submission, or completed personal restore.
