# Production Readiness Checklist

**Status: NOT READY / NOT DEPLOYED.** The local development/testing checkpoint is accepted and considered stable. Items below are production-readiness work, not local development blockers. This checklist is a plan, not evidence of production approval.

## Exact ADK IMS production target
- [x] Create the dedicated ADK IMS D1 using `npx wrangler d1 create adk-ims-production`; UUID returned: `e2210906-2501-4082-80e5-714b2ba43834`.
- [x] Set `wrangler.jsonc` → `env.production.d1_databases[0].database_id` to the returned ADK IMS UUID; top-level local prototype binding is unchanged.
- [ ] Verify the ADK IMS account, newly created database identity, schema and migration state before remote migration.
- [ ] Production Worker script name is `adk-stock-management-production`; verify account/availability before release.
- [ ] Domain: none configured. Decide separately whether to use `workers.dev` or provide and verify the exact Cloudflare custom domain.

## Target and configuration
- [ ] Owner verifies account, Worker, database, domain, and environment identities.
- [ ] Record the exact Cloudflare account; production Worker script name (current top-level name `adk-stock-management`, verify effective named-env script name); D1 name and UUID; and chosen `workers.dev` hostname or custom domain.
- [ ] Local, staging, and production bindings are distinct; the placeholder D1 ID is not used as a target.
- [x] Production `env.production` config explicitly binds `DB` to the newly created ADK IMS production D1 name and UUID; no placeholder remains.
- [ ] Intended `workers.dev` exposure vs. custom domain/route is decided and explicitly configured.
- [ ] Least-privilege secrets and environment configuration are reviewed without committing values.
- [ ] HTTPS, cookie attributes, CORS/origin policy, logging, and alerting are verified for the target.

## Database and recovery
- [ ] With approved read-only target access, actual DDL, triggers, indexes, constraints, and migration history are inspected and reconciled against app assumptions. Current account-list result (`dogtrack`, zero tables) is not schema/migration verification; D1 read-only schema query was denied.
- [ ] Forward migration reviewed against a copy/isolated target; data-preservation checks defined.
- [ ] Backup/recovery method, retention, RPO/RTO, and access controls agreed.
- [ ] Restore rehearsal and post-restore integrity checks documented.
- [ ] Database owner/reviewer accepts schema comparison and recovery evidence.

## Application and security
- [ ] Release candidate build, lint, automated tests, and local integration tests reviewed.
- [ ] Receipt/issue approval and insufficient-stock atomicity verified in isolated test resources.
- [ ] Cross-origin mutation and disabled-account session revocation verified in isolated test resources.
- [ ] Browser critical journeys and responsive behavior verified.
- [ ] Large bundle chunk attributed and optimization decision measured or explicitly accepted.
- [ ] Known warnings and limitations accepted by the release owner.
- [ ] Security and integration review findings are resolved or explicitly accepted with mitigation/owner.
- [ ] `/api/health` no longer reports `local-d1-prototype` in a production deployment, and health checks have defined expected behavior.

## Environment and cutover readiness
- [ ] Local/test/production bindings and Worker environment names are distinct and validated against owner-confirmed target identity.
- [ ] Secret names, ownership, least privilege, rotation, and provider-managed values are reviewed; no values in source/docs.
- [ ] HTTPS domain, session/cookie, CORS/CSRF, observability, redaction, and alert responders verified for the target.
- [ ] Versioned artifact, migration ordering, pre-change recovery point, smoke tests, monitoring window, and stop conditions recorded.
- [ ] Rollback/forward-fix procedure is compatible with the database migration; restore path rehearsed, not assumed.
- [ ] Production cutover review completed and approved before any deployment action.

## Release and approval
- [ ] Versioned artifact, migration order, smoke tests, monitoring, stop conditions, and recovery plan recorded.
- [ ] Separate explicit authorization identifies the exact target and allowed deployment/database operations.
- [ ] Non-production deployment and smoke tests pass before production promotion.
- [ ] Production promotion explicitly authorized and actually verified.

## Pre-deployment stop gate (current)
- [ ] **STOP:** database exists and UUID is configured, but production schema/migrations have not been applied. Do not run remote migrations until separately approved.
- [ ] **STOP:** production migration history/schema has not been inspected; local migrations `0001`–`0010` do not prove remote state.
- [ ] **STOP:** exact domain/route choice and target Cloudflare account have not been confirmed.
- [ ] **STOP:** no backup/restore rehearsal or complete production security review evidence is established.
- [ ] Review `DEPLOYMENT_GUIDE.md` production plan and target-specific Wrangler sketch; this plan itself grants no remote-operation authorization.

No box is checked by implication. The local checkpoint acceptance does not authorize any remote or production operation above. Do not deploy until the production readiness work is complete and reviewed, and separate explicit target/action authorization is received.