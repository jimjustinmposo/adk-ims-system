# Development Roadmap and Phase Gates

**Status:** Phase 3 is accepted as functionally complete. The owner has accepted the Phase 4 local verification checkpoint and considers the ADK IMS local environment stable for continued development and testing. The remaining Phase 4 work is production-readiness planning/review; production remains not ready and undeployed.

## Phase 0 — Idea and constraints
- Capture stock-management goal, Cloudflare Workers/D1 preference, current prototype state, and confirmed approval workflow.
- Confirmed: Member may submit item, supplier, receipt, and issue records; all Member submissions require Admin approval; declined requests remain read-only and display the Admin rejection note; Members view approved inventory/reports but cannot directly edit/delete approved records.

## Phase 1 — Planning & Architecture (completed as project blueprint)
- Review all architecture, requirements, roles/permissions, features, UI, technical, database, API, security, structure, and roadmap documents.
- Reconcile former direct-post permissions with new approval model; document request lifecycle, pending issue policy, account/session design, role matrix, and acceptance tests.
- Identify all unresolved policies and obtain owner review/approval of complete blueprint.
- **Gate:** Phase 1 blueprint was used to guide implementation. This roadmap records current project state rather than reopening its original approval gate.

## Phase 2 — Frontend + Local Database Testing (completed; see repository implementation)
- Inspect existing scaffold, local migrations and uncommitted work; keep all database activity local.
- Reconcile local schema against the verified provided DDL, then add forward migration(s) and local fixtures for requests/revisions/decisions only after review.
- Build UI vertical slices: Member pending submissions and history; Admin review queue; approval effects for items/suppliers/receipts/issues; read-only declined request history with rejection notes.
- Verify pending requests do not affect approved catalogue, stock or reports; verify persistence after restart and local-only boundary.
- **Gate:** Local UI and persistence were carried forward into Phase 3. See current local setup guide for repeatable commands.

## Phase 3 — Backend Development (accepted for current phase)
- Implement authentication, server sessions, Admin bootstrap/account management, authorization, request workflow, audit, and business operations.
- Integrate frontend with real Worker APIs and verified local D1 schema/triggers.
- Test unauthenticated/member/admin authorization, request ownership, duplicate/stale decisions, decline/resubmission, issue concurrency/FEFO, exports and error recovery.
- **Gate:** Owner reports local testing of approval workflow, request rejection notes, permissions, inventory operations, and UX acceptable. Phase 3 accepted for current scope; remaining issues below are tracked as follow-up rather than blockers.

## Phase 4 — Database Finalization & Deployment (current phase; production readiness pending)
- **Accepted local checkpoint:** local migration status, read-only database integrity checks, build validation, and owner-reported application testing are satisfactory. The local environment is stable for continued development and testing; remaining production work is not a local development blocker.
- **Production schema verification:** obtain an owner-reviewed schema-only DDL/index/trigger/constraint/migration-history export from the exact target; verify target identity and compare against intended application assumptions. Resolve incompatibilities and review any target-specific forward migration before requesting execution authorization.
- **Backup and restore:** identify supported recovery capability for the verified database/version, agree retention and RPO/RTO, restrict backup access, and rehearse restoration on an isolated non-production target. Record integrity checks and recovery duration.
- **Environment configuration:** prepare distinct local, test/staging, and production bindings; verify account/database/Worker identity, compatibility settings, domains, cookies, CORS/origin policy, observability, and secret names/ownership without recording secret values.
- **Security and integration verification:** complete the targeted authorization/session/CSRF review; verify receipt/issue effects and insufficient-stock atomicity, critical browser journeys, error paths, monitoring, and migration compatibility against isolated test resources.
- **Cutover plan:** identify artifact/version, change window, pre-change snapshot/recovery point, migration order, smoke tests, stop/rollback-or-forward-fix triggers, operators, and post-release monitoring. Application rollback alone is not assumed to reverse database changes.
- **No cutover yet:** Production deployment must not occur until the above activities are completed and reviewed, followed by separate explicit authorization naming the exact target and allowed operations. This task does not authorize remote database inspection or mutation, secrets setup, remote migration, backup/restore, or deployment.
- **Gate:** production remains NOT READY until every applicable checklist item is evidenced, reviewed, and separately authorized. Local readiness is accepted and may continue independently.

## Accepted Phase 3 follow-up items (not current-scope blockers)
- Add browser interaction coverage for request history and displayed rejection notes.
- Perform additional authorization, CSRF/cross-origin, account-disable session revocation, and security-hardening review.
- Attribute and measure the large JavaScript chunk before selecting an optimization.
- Add broader receipt/issue approval, insufficient-stock atomicity, integration, and non-functional tests.

## Production prerequisites and stop conditions
1. For a future production proposal, obtain actual target DDL, trigger SQL, indexes, foreign keys, and migration history; confirm account-table compatibility.
2. Resolve any remaining material business/security policy decision before production use.
3. Review and verify session/password handling, CSRF/origin protections, account disablement revocation, and approval atomicity on the actual target runtime/database.
4. Stop for owner clarification if target schema, trigger behavior, migration history, or recovery assumptions prevent a safe rollout.

No production D1 migration, seed, inspection, backup/restore, mutation, secret setup, or deployment is authorized by the current Phase 4 work.