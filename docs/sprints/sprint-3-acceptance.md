# Sprint 3 review and release acceptance

December 8, 2026 checkpoint for John's coordination of [#66](https://github.com/Group-12-Project/team-project-app/issues/66), [#70](https://github.com/Group-12-Project/team-project-app/issues/70), [#72](https://github.com/Group-12-Project/team-project-app/issues/72), and [#73](https://github.com/Group-12-Project/team-project-app/issues/73). This record distinguishes automated verification, individual reports, and team acceptance.

## Candidate and automated evidence

The integration candidate is [PR #78 at 2997502](https://github.com/Group-12-Project/team-project-app/commit/29975026fc050b75133d7d747b8d6b1007df040e). Its [GitHub Actions run](https://github.com/Group-12-Project/team-project-app/actions/runs/48186665727) completed successfully on that exact commit. The PR reports 99 tests; the successful CI job includes lint, tests, server type checking, Prisma validation, PostgreSQL regression, recovery/restricted-role verification, and the build. The recovery harness invokes Chromium in the configured CI job.

Code evidence includes Devin's backend in [#75](https://github.com/Group-12-Project/team-project-app/pull/75), Ian's recovery in [#76](https://github.com/Group-12-Project/team-project-app/pull/76), and Ian's frontend in [#77](https://github.com/Group-12-Project/team-project-app/pull/77). Check Nick's branch/PR before finalizing frontend integration and the contribution record.

## Individual review status

| Check | Available evidence | Remaining result |
| --- | --- | --- |
| Backend integration | Devin reports checking `2997502`: sign-in, wrong-password rejection, sign-out/revocation, expiry, account-specific profiles, and save-to-history passed in standard flows. | HOLD MERGE: his two-tab check accepted A's old draft after another tab switched to B, changing B's profile/history. Review [fix PR #80](https://github.com/Group-12-Project/team-project-app/pull/80), require the new regression to pass, and rerun the failed scenario on the fixed candidate. |
| Frontend reconciliation | Ian's frontend is in #77. John reports that Nick is working on his changes. | Obtain Nick's actual branch/PR, compare it with #77, preserve needed changes, and record frontend review on the accepted candidate. |
| Independent recovery | Devin reports the drill passed on macOS arm64, PostgreSQL 17.12, Node 24.22.2: a separate database restored edited name/interests/history; the second profile and empty history stayed independent; old sessions and unsafe targets were rejected; the disposable cluster and archives were cleaned up. | Independent drill and cleanup reported complete. Retain the result for the reviewed candidate; regression verification is still required after application changes. |
| Local startup and sign-in | Ian reported a successful AI-assisted macOS check of application code at `29975026fc050b75133d7d747b8d6b1007df040e`: an esbuild-bundled backend connected to PostgreSQL; both accounts signed in through Vite and loaded separate profiles; a wrong password was rejected; sign-out revoked the session. | Local startup/sign-in check reported complete through the bundled-backend workaround. Ian's exact build/start commands are now in the [backend guide](sprint-3-backend.md#macos-startup-troubleshooting). The default `server:dev` path is not established as fixed. |
| Security and governance | Ian agrees with operator custody/cleanup. Devin reviewed the proposed separation of database ownership, migration access, runtime access, and archive custody and found it sound. His drill supplies a named independent operator and completed cleanup. | Record each environment's actual owner and authorized migration operator; verify intended shared runtime grants; approve separate fixture/evidence retention and an expired-session deletion owner/cadence. This feedback is not whole-team acceptance. |

The communication entries above are user-relayed progress reports, not standup minutes, independent execution by John, or whole-team acceptance. John uses Windows without WSL at this checkpoint. Native Windows recovery is unsupported by the current Unix permission checks; a separate teammate can perform that check on macOS/Linux. This limitation does not block John's documentation and coordination work.

Ian's December 8 follow-up supersedes the earlier report of blocked local sign-in. Devin's later report completes the independent restore/cleanup item while introducing a cross-tab integrity defect that blocks merge. Ian's exact esbuild workaround commands are now documented; the final integrated candidate still needs runtime verification.

## Cross-tab merge blocker

At `2997502`, an editor opened for student A could save after another tab changed the shared cookie to B. The server then applied A's draft to B and created a B history event. Ordinary account-isolation tests and single-tab browser flows did not cover this case.

[PR #80](https://github.com/Group-12-Project/team-project-app/pull/80) proposes server-checked session context on saves and a two-tab Chromium regression. The acceptance requirement is a rejected stale save with both B's profile and history unchanged, including session replacement for the same student. Keep #78 on hold until the fix is verified and reviewed; prior passing CI on `2997502` does not satisfy this requirement.

[CI on fix commit bc6f21b](https://github.com/Group-12-Project/team-project-app/actions/runs/48212340498) passed 106 tests, the database/recovery/restricted-role suites, and the real two-tab Chromium regression with both profiles and histories unchanged. This verifies the fix candidate. Team review and integration of #80 into #78 are still required before lifting the merge hold.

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
- [ ] Resolve the cross-tab save blocker, verify the regression on the fixed SHA, and complete team reviews. Devin's independent restore/cleanup report is recorded above.
- [ ] Accept the final integration candidate and record its full SHA and passing checks. Recheck when code changes.
- [ ] Confirm the instructor's submission example and finalize the [submission text](r4-submission-draft.txt) with only delivered story issues and accessible evidence links.
- [ ] Publish tag exactly `R4` and release named exactly `R4` on the accepted commit, with scope, verification, and limitations.
- [ ] Record all four members' actual presentation participation and demonstrate each delivered story.
- [ ] Check course-staff access and record actual submission separately from GitHub publication.

Devin clarified that Codex performed checks locally on his Mac and requested terminal commands for his own run. The local drill result above is therefore reported AI-assisted execution in his environment; his personal terminal recheck is still planned. Keep that distinction when recording presentation evidence.

Keep issues open until their remaining acceptance criteria have evidence. This document records no merge, release, course submission, or independent restore executed by John.
