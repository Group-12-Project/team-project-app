# GradPath remaining features for Ian

Historical December 8 handoff. The seven product areas and Preferences were subsequently integrated through #85. Use the [current Sprint 3 report](sprints/sprint-3-report.md), [verification record](sprints/sprint-3-verification.md), and [demo guide](product-demo.md) for delivered functionality and current limitations.

December 8, 2026. Inventory of the full product backlog against the pushed Sprint 3 code, using the [canonical seven-feature index #27](https://github.com/Group-12-Project/team-project-app/issues/27). This covers the broader app, not just Sprint 3 acceptance. It does not assign all implementation to Ian or assume unpushed work is absent.

## Preserve the implemented work

The current-student profile has view/edit, field validation, protected academic fields, PostgreSQL persistence, and a displayed credits/course-history summary. Sprint 3 adds two provisioned fictional accounts, sign-in/out, protected sessions, profile history, and recovery tooling; these are in review branches rather than merged into main.

Devin reported successful independent recovery/cleanup through Codex on his Mac; he requested commands for a personal terminal recheck. His cross-tab save defect is addressed in [draft PR #80](https://github.com/Group-12-Project/team-project-app/pull/80). [CI on bc6f21b](https://github.com/Group-12-Project/team-project-app/actions/runs/48212340498) passed 106 tests and the two-tab Chromium regression, which rejects the stale save and checks both profiles and histories stay unchanged. The fix still needs team review and integration into #78. Compare Nick's actual branch/PR before final frontend integration. Governance and release evidence are in [PR #79](https://github.com/Group-12-Project/team-project-app/pull/79).

## Remaining product features

| Area | Remaining work | Existing foundation |
| --- | --- | --- |
| [Accounts and role-aware profiles #5](https://github.com/Group-12-Project/team-project-app/issues/5) | Support prospective, returning, alumni, and advisor accounts/profiles and their approved permissions; generalize beyond the two fictional sign-in fixtures. Define the account-provisioning flow. | Current-student profile and fixture-session implementation. Self-service registration, password reset, or SSO are not established requirements; confirm before adding them. |
| [Student advising and management #12](https://github.com/Group-12-Project/team-project-app/issues/12) | Advisor-only student search, profile/academic/planning views, authorized record creation/updates, validation, persistence, and change attribution. Confirm exactly which fields advisors may change. | Data-model groundwork; no connected advisor workspace/API. |
| [Course discovery and evaluation #6](https://github.com/Group-12-Project/team-project-app/issues/6) | Course search/results/details and side-by-side comparison; consistent workload, difficulty, reading, testing, and group-work characteristics; show ratings/counts separately from official information. | Classes navigation is a placeholder. |
| [Degree progress and schedule planner #9](https://github.com/Group-12-Project/team-project-app/issues/9) | Requirement-based completed/in-progress/planned/remaining progress, current schedule, add/remove future courses, saved semester plans, duplicate checks, and an updating credits/course summary. | Profile shows credits/history. Ian's tested pathway/progress/planning helpers exist, but are not connected to a planner UI/API or saved plans. |
| [Course reviews and alumni guidance #7](https://github.com/Group-12-Project/team-project-app/issues/7) | Eligible users submit/update their own written reviews and structured ratings; aggregate ratings/counts into course pages; enforce ownership/moderation permissions and appropriate alumni attribution. | Course ratings navigation is a placeholder. The alumni-recognition storyboard #8 does not establish implementation. |
| [Academic/career recommendations #10](https://github.com/Group-12-Project/team-project-app/issues/10) | Supported goal management and explained course recommendations using interests, history, prerequisites, and remaining requirements; refresh after input changes and avoid unexplained completed-course repeats. | Editable profile goal/interests and a basic next-course helper; no connected personalized recommendation feature. |
| [Career-readiness skills library #17](https://github.com/Group-12-Project/team-project-app/issues/17) | Browse/search/filter skills, open descriptions/categories, and follow useful resources or next steps; provide empty/no-match states. | Career Readiness navigation is a placeholder. |
| Preferences screen | Confirm which preferences the product needs, then implement their view/edit/persistence and effects on relevant features. | A navigation placeholder exists; no separate accepted feature specification was found. Avoid duplicating the interests/goal fields already in profiles. |

For each selected feature, finish the UI, authorized API, persistence, loading/empty/error states, responsive/keyboard behavior, and end-to-end verification. Database tables, standalone helper functions, storyboard completion, and closed issue status alone do not establish a finished feature.

## Proposed extras requiring selection

- Schedule time-conflict warnings: proposed follow-up under #9, requiring meeting-time data.
- AI interview simulations and automated feedback: proposed extension under #17; not required for its base skills library.
- AI summaries/optimization: [placeholder #60](https://github.com/Group-12-Project/team-project-app/issues/60); define inputs, outputs, and acceptance criteria first.
- Blocked-word/content filtering: [placeholder #61](https://github.com/Group-12-Project/team-project-app/issues/61); define the content and moderation policy first.
- Expanded alumni badges/mentor recognition: storyboard ideas in #8; #7's base requirement is appropriate alumni attribution, not an established rewards system.

## Suggested implementation order

First review/integrate the cross-tab fix, compare Nick's changes, and finish Sprint 3 acceptance. Then confirm the intended full-app scope and prioritize accounts/roles and catalog data, course discovery, planner/progress, reviews, advising, recommendations, and the skills library. Preferences and optional extras need explicit scope before scheduling. Reuse the existing pathway helpers; do not rebuild the working profile flow.

Audit basis: issue bodies #5/#6/#7/#9/#10/#12/#17 and #60/#61; `src/App.jsx`, `src/pages/ProfilePage.jsx`, `src/services/pathwayService.js`, and `server/app.ts` at the reviewed candidate. Only the profile routes have dedicated product pages; Classes, Schedule, Career Readiness, Course ratings, and Preferences route to the future-sprint placeholder. New or unpushed work needs separate comparison. Prepared with Codex assistance for team review.
