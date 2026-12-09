# Sprint 3 activity and contribution record

Updated December 9, 2026. Dates below describe repository events and user-relayed asynchronous updates. They are not reconstructed standup attendance.

## Actual chronology

| Date, America/New_York | Recorded activity | Evidence |
| --- | --- | --- |
| November 24 | John created the Sprint 3 proposal issues #63–#74 and coordinated their organization. The planning discussion proposed storage/security work. Formal sprint estimates and Scrum titles were not supplied as agreed records. | [Issue set](https://github.com/Group-12-Project/team-project-app/issues?q=label%3Asprint-3-proposed) |
| December 6 | Devin committed session authentication, ownership/history, migration and runtime grant work. | [#75](https://github.com/Group-12-Project/team-project-app/pull/75), ba96364 |
| December 8 | Ian published recovery, session UI, integration checks, and initial report/security evidence. | [#76](https://github.com/Group-12-Project/team-project-app/pull/76), [#77](https://github.com/Group-12-Project/team-project-app/pull/77), [#78](https://github.com/Group-12-Project/team-project-app/pull/78) |
| December 8 | John prepared expanded governance/security and acceptance documents, checked issue history, and moved #72 to In Progress at 7:42 p.m. EST. | [#79](https://github.com/Group-12-Project/team-project-app/pull/79), existing acceptance checkpoint |
| December 8–9 | Devin's relayed testing identified the cross-tab save defect. John-authored fix #80 and Ian's combined #81 added and verified editor/sign-out context checks. Nick supplied Windows PostgreSQL startup changes and verification. | [#80](https://github.com/Group-12-Project/team-project-app/pull/80), [#81](https://github.com/Group-12-Project/team-project-app/pull/81), [#82](https://github.com/Group-12-Project/team-project-app/pull/82) |
| December 9 | John authorized and coordinated merging the fixed Sprint 3 candidate after combined CI. #78 merged at 4cf29f5. | [#78](https://github.com/Group-12-Project/team-project-app/pull/78), run 48332553012 |
| December 9 | Ian completed connected product flows in #83. Devin completed backend APIs in #84. John requested integration because both changed shared routes/schema. Devin prepared #85 with both histories. | [#83](https://github.com/Group-12-Project/team-project-app/pull/83), [#84](https://github.com/Group-12-Project/team-project-app/pull/84), [#85](https://github.com/Group-12-Project/team-project-app/pull/85) |
| December 9 | Final CI exposed a timestamp precision issue in an ended-assignment test fixture. The fixture was corrected, the denial assertions stayed in place, and run 48357613002 passed. John authorized the final merge at 62dea86. | [Fix](https://github.com/Group-12-Project/team-project-app/commit/4f301bf0def8cc1ec99e97bff7dcc01bd2fa7942), [CI](https://github.com/Group-12-Project/team-project-app/actions/runs/48357613002), [#85](https://github.com/Group-12-Project/team-project-app/pull/85) |
| December 9 | John relayed the completed product demo and coordinated individual presentation sections. He later supplied the Drive recording. Anonymous MP4 access and the 7:49.48 duration were checked, while participation/content review remains unverified. | User-relayed status; [demo walkthrough](../product-demo.md) |
| December 9 | John requested completion of Sprint 3. Closeout updates the stale analysis/report and links delivered work to current issue evidence. Project transitions are recorded at the time they occur. | Closeout branch and final PR |

## Contribution evidence

At 21:55:54–21:56:04 UTC on December 9 (4:55:54–4:56:04 p.m. EST), #63/#64/#67/#68/#71 were closed based on final verification. The existing Project Status field was then updated to Done for those five. #65/#66/#69/#70/#72/#73 remain In Progress for their remaining acceptance or course-delivery work; #74 remains Todo. The original issue set now has seven open items. These were current-time updates. The earlier timeline and flat historical counts remain intact.

| Member | Verified work |
| --- | --- |
| John, johnmi-works | Project/backlog coordination, API contract/integration setup, security/governance documents in #79, cross-tab fix #80, integration review and merge coordination, the deterministic ended-assignment fixture fix, and final documentation/release coordination. Codex assisted these tasks. |
| Devin, dsehgal-projects | Session/history backend #75, role-aware APIs and data/grants #84, both-contract reconciliation and upgrade verification #85, and relayed macOS independent recovery and API checks. |
| Ian, Ian-Peterson | Pathway helpers #40, recovery #76, frontend sessions #77, initial Sprint 3 integration #78/#81, connected product #83, and PostgreSQL/browser verification. |
| Nick, nwhitton-hash | Earlier UI/profile contributions remain in their original history. Sprint 3 #82 supplies the Windows PostgreSQL executable/pipe fix and documented browser verification. His presentation topic is UI. That topic does not change authorship of Ian's product implementation. |

John is the recorded coordination lead. Backend/database, UI/product, and verification responsibilities above describe the actual work. Formal Product Owner/Scrum Master appointments were not supplied. No daily meeting series or historical effort estimates are inferred from commits.

## Reflection

The team benefited from an existing API contract, shared Prisma models, and reusable planning logic. Disposable database tests and real-browser checks found issues that isolated unit tests did not expose.

The board and written acceptance record lagged the code. Independently implemented API and product branches also overlapped in migrations and write behavior. Earlier contract comparison and contemporaneous board updates would reduce that reconciliation work.

Record future progress and scope changes when they happen. Use the same fixture accounts and connected environment for a demo, and distinguish a tested commit from a separately provisioned hosted instance.

## Measurement

The [open-issue series](sprint-3-burndown.csv) counts the twelve original proposal issues as one item each. It includes parent stories and supporting tasks and the deferred #74. It measures issue bookkeeping, not story-point effort. The November 24–December 8 counts were verified from issue histories. Closeout adds the December 9 observation and records closures prospectively. No historical closures, planning estimates, or lane changes are backdated.
