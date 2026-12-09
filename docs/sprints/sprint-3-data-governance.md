# Sprint 3 data governance and operating procedures

Updated December 9, 2026 for the fictional course project at merged application [62dea86](https://github.com/Group-12-Project/team-project-app/commit/62dea86d1c7f462a823ef204c385cb15a0ccd2a5). John prepared the closeout with Codex assistance. This record documents actual controls, reported operation, recommended procedures, and the decisions still requiring the team/environment owner.

## Data and purpose

| Data | Purpose and access | Retention/cleanup status |
| --- | --- | --- |
| Fictional accounts, profiles, academic records, interests and goals | PostgreSQL supports sign-in, planning and advising. Student lifecycle status is distinct from student/advisor/admin permissions. Students access their own data. Advisors access active assignments through server checks. | Keep demonstration fixtures available for course review. A final disposal date and evidence-retention requirement have not been supplied. |
| Password hashes | Salted scrypt verification. Provision passwords privately and keep them out of reports, screenshots and commits. | Disable a removed account and revoke its sessions. Credential rotation is a separate operator action. |
| Session digests | Eight-hour sessions with browser HttpOnly/SameSite cookies and captured edit context. | Expired sessions fail authentication. Sign-out and credential reprovisioning revoke sessions. General expired-row cleanup needs an agreed owner/cadence. |
| Change metadata | Actor/profile references, timestamps and field names support attribution. Self-service history is account-scoped and bounded. | The API limit is a display limit. Historical rows persist until an approved cleanup action. |
| Reviews, plans and preferences | Validated, owned records. Eligible authors edit their own review, and only a moderator publishes it. | Preserve demonstration state for review. Approval and stored content are subject to the same fictional-data scope. |
| Recovery archives | Private, ignored local storage for an explicitly chosen fictional database. Archives may contain password hashes. Session rows are excluded. | The drill operator retains custody and confirms removal of disposable targets/archives after recording sanitized results. Devin reports cleanup of his independent macOS drill. |
| Logs, screenshots, CI and course videos | Evidence of functionality and engineering decisions. | Keep only sanitized evidence for the instructor's required review period. The exact retention period and recording links remain for the team to provide. |

No real institutional student records are part of this workflow. A future real-data deployment requires authorized sources, classification, approved storage and access, retention, and incident procedures established with the institution. This document makes no legal-compliance finding.

## Responsibilities and actual environment evidence

| Environment or duty | Recorded operator/responsibility | Verification boundary |
| --- | --- | --- |
| Project coordination and document closeout | John coordinates evidence, review, and release preparation. | This is a functional project responsibility, not an invented formal Scrum appointment. |
| Backend and database implementation | Devin implemented backend controls/grants and prepared #84/#85. | Authorship alone does not identify ownership of a hosted database account. |
| Recovery and automated verification | Ian implemented the recovery and browser tooling. Devin's separate Codex-assisted macOS drill/cleanup was relayed by John. | Preserve the AI-assisted execution distinction. A separate personal terminal recheck was described as planned. |
| CI disposable PostgreSQL | GitHub runner creates isolated fixtures and restricted runtime credentials for the verification harness. | [Run 48357613002](https://github.com/Group-12-Project/team-project-app/actions/runs/48357613002) passes permitted operations and denials, restore integrity, and browser/API checks. |
| John's local Windows practice copy | Codex-assisted setup on John's computer used a new fictional database, migration login, and restricted runtime login. | Startup and advisor/moderation API checks passed. Browser automation was unavailable. Native Windows archive permission checks remain limited. |
| Shared hosted demo | John reports that Devin prepared the hosted instance and supplied fictional accounts. | Actual database owner, authorized migration operator, grants, provider backup configuration and retention need confirmation. A reachable website does not establish those settings. |

## Account and permission procedure

1. Identify the target environment and authorized operator before changing shared data or grants.
2. Apply reviewed migrations with the migration login. Preserve existing rows, sequences, constraints, and transaction permissions.
3. Use both [Sprint 3 grants](../../scripts/sprint3-runtime-grants.sql) and [full-app grants](../../scripts/full-app-runtime-grants.sql) for the restricted runtime login.
4. Configure the server with runtime credentials, keep migration credentials separate, and verify allowed and denied operations under the actual intended login.
5. Provision fixture credentials through ignored private configuration using the documented seed. Remove provisioning plaintexts from the server environment afterward.
6. To remove access, disable the account and revoke its browser sessions. End advisor assignments as appropriate. Revoke or rotate database credentials separately if database access changes.
7. Record the operator, date, reviewed revision, actions and sanitized outcomes.

The local quickstart can use a local owner for convenience. It is a fictional development mode. It cannot establish that the hosted runtime has the restricted grants.

## Backup, recovery and cleanup procedure

The [recovery guide](sprint-3-recovery.md) and isolated harness require a new, explicitly named recovery target. Verify the source cluster identity and reject source/shared/ambiguous targets before a restore.

The operator keeps custody of archives, uses private local storage, and records edited fields, related interests/history, second-account isolation, rejection of old sessions, and target refusal. The operator confirms exact disposable database and archive names before cleanup. Preserve sanitized evidence rather than raw archives.

An archive retained for an unresolved drill needs a named custodian and a deletion trigger. Future shared/provider backups, schedules and encryption require the actual environment owner's evidence. The automated local drill does not verify provider backups.

## Proposed course-fixture retention decision

Keep the fictional demo database available until required grading/review is complete. After the course submitter confirms that sanitized evidence is sufficient, the actual environment owner approves removal of the disposable fixture database and archives. Retain sanitized submission evidence for the instructor's required period.

This is the documented proposal. The team has not supplied an approved cutoff, the evidence-retention requirement, or the operator/cadence for expired-session and history cleanup. Record the actual decision under [#70](https://github.com/Group-12-Project/team-project-app/issues/70) before claiming an operating policy is approved.

## Incident handling and institutional scope

Report suspected project exposure privately to the project coordinator and actual database owner. Record time, affected component and sanitized symptoms. Revoke affected access, preserve necessary sanitized evidence, investigate the cause, and record the resolution. Do not post credentials or raw records.

The prior draft identified university information-classification, student-record and incident-reporting policy sources for a future institutional deployment. Their applicability and current wording require institutional review before using real records. No such deployment is approved by this course-fixture procedure.

## Decisions still requiring input

- Actual hosted database owner and authorized migration operator, with sanitized runtime-grant evidence.
- Course-fixture and sanitized-evidence retention requirements and disposal trigger.
- Expired-session/history cleanup owner and cadence.
- Actual project/course incident contact.
- Team review/understanding of this procedure and the security analysis.

The deliverable records the implemented safeguards and the unresolved operating decisions explicitly. It does not replace human approval with an automated test result.
