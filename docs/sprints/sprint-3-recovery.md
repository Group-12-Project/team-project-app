# Sprint 3 profile recovery and verification

Issues [#65](https://github.com/Group-12-Project/team-project-app/issues/65) and [#71](https://github.com/Group-12-Project/team-project-app/issues/71). The recovery work builds on Devin’s Sprint 3 backend at [ba96364](https://github.com/Group-12-Project/team-project-app/commit/ba9636445ea83c64ae3cb18d601f4009fc62ba1f).

## Operator procedure

Use macOS or Linux with PostgreSQL 17 client/server tools and Node 24, matching the team's current quickstart and CI runtime. CI verified Ubuntu; record the actual environment for any teammate run. Native Windows is not supported by this recovery workflow's Unix permission checks. This limitation concerns recovery tooling, not browser access to the application. Follow the full backend guide for the restricted runtime role; the abbreviated local setup alone does not verify least-privilege access.

Use fictional data in a local cluster initialized with `npm run db:local:init`. Follow the [backend setup](sprint-3-backend.md) to migrate the source and provision fictional accounts. Start the cluster before running the commands. If you set `POSTGRES_BIN` or `LOCAL_POSTGRES_PORT` for initialization, use those same settings here. Use PostgreSQL client binaries that match the local server.

1. Save an edit through the profile API or the integrated UI. Record which fictional account you edited, the expected interests or name, and the history event.
2. Create an archive of the local source and restore to a new database:

   ```sh
   node scripts/profile-recovery.mjs backup gradpath_local sprint3-drill.dump
   node scripts/profile-recovery.mjs restore gradpath_recovery_drill sprint3-drill.dump
   ```

3. Start a separate local backend with `DATABASE_URL` pointing to the recovery database. Use fictional credentials from the source and a separate local HTTP port. Sign in again and confirm the edited profile and its event. Verify the other account shows only its own profile and history.
4. Delete the drill archive and remove the disposable recovery database after review. Keep classroom evidence to sanitized results and commit links. Record the reviewer, date, candidate SHA, and outcome.

The backup includes profiles, users, interests, relationships, password hashes, and profile-change events. It preserves the sessions table structure and omits all session rows so no old session can carry over. Treat the archive as sensitive. Keep it in the checkout’s ignored, owner-only `.local-postgres/backups` directory. Use archives created by this workflow. PostgreSQL restore executes archive contents with the operator’s privileges.

The commands use the checkout’s private local credentials and verify the cluster’s data directory before operations. Restore accepts only a new `gradpath_recovery_...` database in that cluster and uses a single transaction for the archive. It refuses the source, other target names, and preexisting recovery databases. If a restore fails after creation, inspect the private archive and use a fresh target name. Database roles and access grants need separate configuration. The [Sprint 3 runtime grants](../../scripts/sprint3-runtime-grants.sql) apply after role creation as described in the backend setup.

## Acceptance evidence

### Personal terminal recheck on macOS

Devin requested commands to repeat the Codex-assisted check himself. With Node 24 and PostgreSQL 17 already installed, use a fresh checkout of the fixed candidate below. The `POSTGRES_BIN` line assumes a Homebrew PostgreSQL 17 installation; otherwise set it to the actual PostgreSQL 17 bin directory.

```sh
node --version
git clone --branch fix/sprint3-editor-session https://github.com/Group-12-Project/team-project-app.git gradpath-terminal-check
cd gradpath-terminal-check
git checkout bc6f21b6e62feab0bcc3f3dc519505b6aab4a3bd
export POSTGRES_BIN="$(brew --prefix postgresql@17)/bin"
npm ci
npm run db:generate
TMPDIR=/tmp node --import tsx scripts/verify-profile-recovery.ts
```

Confirm the first command reports Node 24 before proceeding. The isolated harness provisions randomized fictional accounts in its own temporary cluster, verifies restore and runtime/session boundaries (including stale-save HTTP rejection), then cleans up. It does not use the shared database. Report the tested SHA, environment, result, errors, and cleanup. This command does not open a browser; Chromium coverage on this exact fix candidate is available in [CI](https://github.com/Group-12-Project/team-project-app/actions/runs/48212340498).

### Automated drill evidence

Run the isolated drill with `npm run db:generate`, then `node --import tsx scripts/verify-profile-recovery.ts`. It creates its own cluster and random fictional credentials. On systems with Unix socket path limits, use a short temporary root, for example `TMPDIR=/tmp`.

| Check | Evidence |
| --- | --- |
| Separate recovery | The drill saves a non-seed name and interest via HTTP, restores them, and compares both accounts and the saved event through a separate backend. |
| Recovery guardrails | The drill checks owner-only file permissions, rejects archive overwrite, missing/corrupt archives, and existing or non-recovery database names. It checks that restored sessions are empty and the old session is rejected. |
| Backend security | The drill reruns the session, history, rollback, cross-site rejection, and role-grant suite using a separate disposable database and a restricted login. |
| Local regression, December 8, 2026 | All 93 existing tests, lint, server typecheck, and build passed. The local sandbox denied the loopback listener before the database drill could start. Check the pull request’s Actions runs for execution on the branch. |
| Team and browser verification | Chromium passed on [integration candidate 2997502](https://github.com/Group-12-Project/team-project-app/actions/runs/48186665727). Devin reports the independent macOS restore and cleanup passed; comparison of Nick's work remains pending. [PR #80 CI](https://github.com/Group-12-Project/team-project-app/actions/runs/48212340498) passed the cross-tab save regression. Team review and verification of the final integration commit are still pending. Record the operator, candidate SHA, environment, restored edits/interests/history, second-account isolation, old-session rejection, errors, and cleanup in the [acceptance record](sprint-3-acceptance.md). |

This procedure addresses Availability, Storage, and Technology in McCumber’s Cube. Private archive custody and cleanup add Policies and Practices safeguards. Session omission also supports Confidentiality. The drill measures recovery of saved data from a snapshot. Backup scheduling, encryption at rest beyond workstation controls, off-host disaster recovery, and production retention are outside this fictional-data workflow.

AI assistance was used to draft the recovery implementation, verification harness, and procedure. Team review and recorded acceptance are pending.
