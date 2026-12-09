# Development Roadmap and Phase Gates

**Status:** Revised Phase 1 plan. Each phase is a separate approval gate; stop at each gate.

## Phase 0 — Idea and constraints
- Capture stock-management goal, Cloudflare Workers/D1 preference, current prototype state, and confirmed approval workflow.
- Confirmed: Member may submit item, supplier, receipt, and issue records; all Member submissions require Admin approval; declined requests can be revised/resubmitted; Members view approved inventory/reports but cannot directly edit/delete approved records.

## Phase 1 — Planning & Architecture (current)
- Review all architecture, requirements, roles/permissions, features, UI, technical, database, API, security, structure, and roadmap documents.
- Reconcile former direct-post permissions with new approval model; document request lifecycle, pending issue policy, account/session design, role matrix, and acceptance tests.
- Identify all unresolved policies and obtain owner review/approval of complete blueprint.
- **Gate:** Owner explicitly approves Phase 1. No further implementation phase begins before approval.

## Phase 2 — Frontend + Local Database Testing (only after Phase 1 approval)
- Inspect existing scaffold, local migrations and uncommitted work; keep all database activity local.
- Reconcile local schema against the verified provided DDL, then add forward migration(s) and local fixtures for requests/revisions/decisions only after review.
- Build UI vertical slices: Member pending submissions and history; Admin review queue; approval effects for items/suppliers/receipts/issues; declined request revision/resubmission.
- Verify pending requests do not affect approved catalogue, stock or reports; verify persistence after restart and local-only boundary.
- **Gate:** Demonstrate usable UI and local persistence; wait for explicit Phase 3 approval.

## Phase 3 — Backend Development (only after Phase 2 approval)
- Implement authentication, server sessions, Admin bootstrap/account management, authorization, request workflow, audit, and business operations.
- Integrate frontend with real Worker APIs and verified local D1 schema/triggers.
- Test unauthenticated/member/admin authorization, request ownership, duplicate/stale decisions, decline/resubmission, issue concurrency/FEFO, exports and error recovery.
- **Gate:** Demonstrate full local app and tests; wait for explicit Phase 4 approval.

## Phase 4 — Database Finalization & Deployment (only after Phase 3 approval)
- Verify target/remote schema, triggers, binding/account identity, backups/recovery, production secrets, monitoring and rollout plan.
- Prepare and review forward-only production migration; execute only after separate explicit production authorization.
- Deploy and smoke-test only with explicit authorization for the named target.
- **Gate:** Report actual verification and remaining risks; never claim unverified deployment.

## Dependencies and stop conditions
1. Obtain actual existing database DDL, trigger SQL, indexes, foreign keys, and migration history; confirm any account table.
2. Confirm interpretation of approval for additions, Member request visibility, self-approval, decline-note policy, and account setup/reset.
3. Verify session/password-hash feasibility on the actual Worker runtime and local D1 atomic decision behavior.
4. Stop for owner clarification if existing triggers/schema prevent safe approval atomicity or if a material permission policy conflicts with this blueprint.

No production D1 migration, seed, or mutation is part of the current phase.