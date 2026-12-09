# GradPath Sprint 3 report

Updated December 9, 2026. The storage/security increment is integrated in [main at 62dea86](https://github.com/Group-12-Project/team-project-app/commit/62dea86d1c7f462a823ef204c385cb15a0ccd2a5). [PR #85](https://github.com/Group-12-Project/team-project-app/pull/85) combines the working product UI and backend. [Verification](sprint-3-verification.md), [security analysis](sprint-3-security-analysis.md), [governance](sprint-3-data-governance.md), [activity record](sprint-3-activity-log.md), [acceptance](sprint-3-acceptance.md), and [submission text](r4-submission.txt) form the closeout package.

## Goal and delivered increment

The Sprint 2 baseline, 1032df7, already supported PostgreSQL-backed profile editing and validation. Sprint 3 added:

| Story | New behavior | Implementation result |
| --- | --- | --- |
| [#63](https://github.com/Group-12-Project/team-project-app/issues/63) Sign in and access only your own profile | Server-side sessions, password verification, account ownership, sign-out/expiry, protected UI, cross-site and stale-tab rejection | Merged. HTTP, component and Chromium evidence passes. |
| [#64](https://github.com/Group-12-Project/team-project-app/issues/64) View profile change history | Transactional field-name events with server time and actor/profile references, protected bounded history, no-op and rollback behavior | Merged. Database and browser history checks pass. |
| [#65](https://github.com/Group-12-Project/team-project-app/issues/65) Recover stored profiles | Backup and restore to a separate disposable database, edited data/history integrity, unsafe-target and old-session refusal | Tooling and automated checks pass. Devin's separate Codex-assisted macOS drill and cleanup were relayed by John. Ongoing custody/retention decisions remain in #70. |

The full product work subsequently integrated seven feature areas and Preferences: role-aware profiles, course discovery/comparison, reviews/moderation, program progress and semester plans, assigned-student advising, goals/recommendations, skills/resources, and stored scheduling preferences. Ian's #83 and Devin's #84 were reconciled in #85. This additional scope does not erase the three Sprint 3 stories or relabel baseline work as new.

## Verification and resolved defects

[CI run 48357613002](https://github.com/Group-12-Project/team-project-app/actions/runs/48357613002) passed on 4f301bf before merge. It passed 110 tests in 14 files, lint, server type-checking, Prisma validation, PostgreSQL regressions, recovery/restricted-role checks, both HTTP/API contracts, Sprint 3 and product Chromium, and the build.

The earlier 2997502 cross-tab blocker was fixed and verified in #80/#81. Nick's #82 fixed native Windows local-startup issues. The #85 integration unified duplicated skill/rating fields and advisor/review write behavior. Its initial CI failure came from rounding an ended-assignment fixture timestamp. A clearly past fixture time fixed the test while preserving the denial assertions.

The [verification matrix](sprint-3-verification.md) distinguishes automated evidence, teammate reports, platform limitations, and the current unverified hosted review-writing report [#86](https://github.com/Group-12-Project/team-project-app/issues/86).

## Security and data handling

The [McCumber analysis](sprint-3-security-analysis.md) covers seven implementation-specific concerns across confidentiality, integrity, availability, storage, transmission, processing, and technological/procedural/awareness safeguards. It records mitigations, priorities, evidence and residual work.

The [governance procedure](sprint-3-data-governance.md) covers fictional data, account and assignment access, secrets, migrations, audit metadata, archive custody, cleanup, and incidents. Actual hosted database ownership/grants, approved retention and broader session cleanup remain explicitly unconfirmed. Rate limiting/bounded-processing follow-up remains [#74](https://github.com/Group-12-Project/team-project-app/issues/74).

## Backlog and actual progress

| Work | Evidence/current result |
| --- | --- |
| #63/#67/#68 | Session/backend/UI implementation merged and verified |
| #64/#69 | History implementation merged and verified; longer-term retention remains a #70 decision |
| #65 | Recovery implementation and automated drill verified, separate macOS drill reported; final operational custody/retention remains in #70 |
| #66 | Updated source-based security analysis prepared for human team review |
| #70 | Concrete operating procedures and grant-test evidence prepared; owner and retention confirmations remain |
| #71 | Final integrated candidate and defects traced in verification record; hosted follow-up remains separately recorded |
| #72 | Real activity and contribution record updated, prospective board reconciliation; formal Scrum appointments and any additional standup records require actual team evidence |
| #73 | R4 publication and final submission package prepared; course upload and recording links require the submitter |
| #74 | Deferred availability hardening candidate |

The [board](https://github.com/orgs/Group-12-Project/projects/1/views/6), [activity record](sprint-3-activity-log.md), and [burndown data](sprint-3-burndown.csv) preserve actual timing. On December 9, issues #63/#64/#67/#68/#71 were closed with verified evidence and moved to Done. The seven remaining original issues are open: six In Progress for operational/review/course-delivery work and deferred #74 in Todo.

![Actual original open-issue count from November 24 through December 9](sprint-3-burndown.svg)

The open-issue series counts proposal items, not remaining engineering effort or story points. Formal sprint estimates were not supplied, so no effort burndown is reconstructed. The drop on December 9 records the actual closeout transitions, not an assumption that all implementation occurred on that date. Follow-up #86 is outside this original twelve-issue series.

## Engineering decisions and reflection

Use the session-selected owner on the server and bind client writes to their captured session. Store minimal change metadata in the same transaction as a material edit. Keep migration and runtime logins separate, test both allowed and denied operations, and restore into isolated targets.

The team retained the additive backend migration, integrated the remaining product fields once, and shared advisor/review write transactions across the API contracts. Moderator approval remains required for publication.

The main challenges were cross-tab cookie sharing, the proxy origin/Host mismatch, native Windows PostgreSQL startup, independently developed schema overlap, and timing-sensitive test data. Specific fixes and authorship are linked in the activity and verification records.

Working API contracts and reusable helpers helped delivery. The code progressed faster than the board and documentation. Earlier integration of independent branches and current-time recording of scope/progress would improve the next iteration.

## Remaining work and course delivery

Finalize owner/retention/cleanup decisions and formal Scrum-role evidence with actual team input. Verify the reported review-writing availability issue on the hosted demo using current credentials. Keep real university records outside the fictional course workflow pending institutional review.

The [product demo recording](https://drive.google.com/file/d/1c1Wn1281mupYn5YuekTxxnE6qNWaVvlr/view?usp=sharing) is accessible anonymously and its MP4 duration is 7 minutes 49.48 seconds. The separate final-project deliverable requires a 5–10 minute product demo, a 7–10 minute team-process presentation, slides, and all-member participation. That recording/submission process is separate from GitHub release publication.

AI assistance was used for implementation, verification, source review, and documentation. Team members remain responsible for understanding and explaining their work.
