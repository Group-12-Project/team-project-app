# Sprint 3 data governance procedures

Prepared December 8, 2026 for [#70](https://github.com/Group-12-Project/team-project-app/issues/70), building on Ian's security analysis and Devin's backend controls at [2997502](https://github.com/Group-12-Project/team-project-app/commit/29975026fc050b75133d7d747b8d6b1007df040e). John coordinates this documentation with Codex assistance. The procedures below are proposed for team review; named people, retention dates, and shared-environment settings still require confirmation.

## Scope and responsibilities

Sprint 3 uses fictional, pre-provisioned student accounts. Keep the fixtures in documented local or disposable test databases. The application does not connect to university records. Using real student records would require a separate review of institutional authorization, classification, storage, retention, and access requirements.

| Responsibility | Procedure | Person to confirm |
| --- | --- | --- |
| Review coordination | John collects review results and decisions, links evidence to #66/#70/#72/#73, and records unresolved limits. | John; this documentation is underway. |
| Database administration | The actual environment owner controls migration credentials, account removal, grants, and shared changes. Devin reviews the backend requirements with that owner. | Devin identifies the environment and owner; no owner is inferred from authorship. |
| Backup custody | The independent restore operator controls the archive used for the drill and confirms cleanup of the archive and recovery database after recording results. The creator keeps custody until any private handoff to that operator is recorded. | Ian agrees with operator custody. Devin performed the independent drill and reports its disposable cluster and archives cleaned up. Name an operator for future drills. |
| Application review | Each reviewer records the candidate SHA, environment, checks, and results. Ian's implementation/CI evidence and another teammate's restore demonstration remain distinct records. | Reviewers confirm their own checks in the [acceptance record](sprint-3-acceptance.md). |

## Data inventory and access

| Data and purpose | Storage and permitted access | Retention and cleanup proposal |
| --- | --- | --- |
| Fictional student identity, academic profile, goals, and interests | PostgreSQL. Signed-in students access their own profile through the API. Only preferred name, academic interests, and career goal are editable through that interface. | Preserve the disposable fixtures through the required demonstration/review period, then let the database owner remove the disposable database after confirming course evidence requirements. Team confirms the cutoff. |
| Password verification hashes | PostgreSQL users. Provision plaintext passwords privately; the runtime role reads hashes to verify sign-in. | Disable access and revoke sessions when an account is removed or credentials are suspected exposed. Do not copy hashes or passwords into evidence. |
| Session token digests | PostgreSQL sessions. The browser receives an HttpOnly cookie; the database holds the digest and expiry. | Authentication rejects expired sessions after eight hours. Sign-out revokes the current session, and reprovisioning credentials revokes that account's sessions. Broader scheduled deletion is not implemented; the owner must agree a cleanup procedure. |
| Profile-change metadata | PostgreSQL history stores actor/profile references, time, and changed-field names. The API scopes reads to the signed-in account and returns at most 100 events. | Keep with the fictional profile until the agreed course cleanup. The response limit does not delete older rows. No automatic history-retention job is implemented. |
| Recovery archives | Ignored, private local `.local-postgres/backups` directory. Archives include hashes and profile data. All session rows are omitted; the session table structure remains. | Delete drill archives after results are recorded and any failed restore is investigated. An archive needed for further review stays private with a named custodian and an agreed deletion date. Devin reports cleanup completed for his independent drill. |
| Logs and classroom evidence | Local diagnostics and CI logs; share sanitized check results, commit links, and fictional UI screenshots. | Retain sanitized evidence for the instructor's required period. Exclude connection strings, passwords, hashes, cookies, and raw archives. Confirm the evidence-retention requirement before deleting it. |

The runtime role's granted access spans accounts at the database level. The API supplies the account boundary; a stolen database login would have a wider impact than one stolen browser session. Protect runtime credentials separately from migration credentials. Shared hosting/backup locations and actual runtime grants remain unverified.

## Provisioning and migration procedure

Before finalizing shared access, complete this environment register with actual people and sanitized checks. Implementation authorship does not authorize migration access.

| Environment | Owner and authorized migration operator | Runtime grant verification |
| --- | --- | --- |
| Devin's disposable macOS restore drill | Devin is the reported operator; the isolated harness used local owner credentials and removed the disposable cluster after the drill. This does not identify an owner for a separate shared database. | The isolated drill passed, as reported by Devin; no shared grants are inferred. |
| Each teammate's local development database | Its actual operator must identify the owner and who can apply migrations before further use. | Record whether the app uses the restricted role or the local owner login. |
| Shared/hosted database, if used | Actual owner and authorized migration operator still to be named for that environment. | Unverified until the intended runtime login is checked in that environment. |

1. Identify the database, its owner, and whether it is a disposable local database or a shared environment. Obtain the owner's review before any shared change.
2. Apply reviewed migrations with the migration login. Preserve required sequence and transaction permissions.
3. Provision the fictional accounts using private environment values as described in the [backend guide](sprint-3-backend.md). Remove provisioning passwords from the application environment afterward.
4. Create the restricted runtime login and apply the [runtime grants](../../scripts/sprint3-runtime-grants.sql). Switch the application connection to that login. Merely using two differently named URL variables does not prove that permissions differ.
5. Run the documented session/grant suite in a separate disposable database. Record permitted operations and the expected denials without connection strings. Repeat environment-specific grant checks under the intended shared runtime account before claiming shared permissions are verified.

The abbreviated local quickstart leaves the local cluster owner as the application login unless the operator performs the runtime-role steps. It can support a fictional UI demo; it does not demonstrate least-privilege runtime operation.

## Access removal and incident procedure

For course fixture access, the database owner disables the affected account and revokes its sessions. The backend checks active account status on protected requests. A person who holds database credentials requires separate credential revocation or rotation; signing out a browser does not revoke a database login.

For a suspected course-project exposure, privately report the time, affected component, and sanitized symptoms to the project maintainer and course contact. The responsible owner revokes affected access and coordinates investigation. Keep credentials and raw records out of public issues. Record the corrective work and review result under #70.

For suspected incidents involving university information resources, follow [OneIT's reporting guideline](https://oneit.charlotte.edu/resources/standards-guidelines/standard-for-managing-information-security-incidents/guideline-for-reporting-information-security-incidents/), which calls for immediate reporting to OneIT. Team discussion does not replace that reporting route. Follow OneIT's directions for preserving a potentially compromised university system.

## Recovery and deletion procedure

Follow the [recovery guide](sprint-3-recovery.md) in a supported environment, using a private local cluster and a new recovery database. Record an edited profile, its interests/history, and the other account's isolation before and after restore. Confirm old sessions do not carry into the recovered database. Never use the source/shared database as the restore target.

After verification, the operator confirms the exact recovery database and archive names before removing only those disposable items. Record cleanup or a remaining private archive custodian and deletion date. Keep the source database intact. Shared-environment backups, encryption, schedules, and retention remain separate decisions for the actual owner.

## Institutional references and unresolved questions

References checked December 8, 2026:

- [University Policy 402](https://legal.charlotte.edu/policies/up-402/) addresses student education-record access, confidentiality, disclosure, and amendment. A fictional prototype is not evidence that a real-record deployment meets those requirements.
- [OneIT's information-classification standard](https://oneit.charlotte.edu/resources/standards-guidelines/standard-for-information-classification/) requires appropriate classification of university information. Confirm the responsible data owner and applicable classification before introducing university-managed data.
- [OneIT's incident-reporting guideline](https://oneit.charlotte.edu/resources/standards-guidelines/standard-for-managing-information-security-incidents/guideline-for-reporting-information-security-incidents/) identifies the reporting route for suspected incidents involving university information resources.

Questions for any future real-data deployment are the approved data source/owner, applicable classification, authorized users, approved storage and backup locations, required retention/deletion schedule, and incident responsibility. This sprint records those unresolved questions and makes no legal or institutional compliance claim.

## Decisions awaiting team review

Ian's feedback supports custody by the independent restore operator and confirmation of cleanup after recording the result. Devin subsequently reported completing that independent drill and cleanup, and supported the proposed access/custody separation. Both reports were relayed by John on December 8. Approved retention cutoffs, the separate sanitized-evidence retention period, and the expired-session deletion owner/cadence remain undecided. Eight-hour session expiry prevents access but does not itself delete all expired rows.

- [ ] Identify the actual database environment owner and verify any shared runtime grants.
- [x] Record the completed independent drill operator and cleanup: Devin reports both the disposable cluster and archives cleaned up. Assign custody separately for any future archive.
- [ ] Accept or amend the proposed fictional-data retention and cleanup procedure; record the cutoff and evidence-retention requirement.
- [ ] Agree the expired-session cleanup operator and procedure.
- [ ] Confirm the project/course contact and record the reviewer's name, date, candidate SHA, and changes requested.

No team approval or personal demonstration is implied by this draft. Record actual replies in the [acceptance record](sprint-3-acceptance.md).
