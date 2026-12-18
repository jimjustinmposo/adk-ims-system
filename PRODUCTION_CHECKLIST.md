# Production Readiness Checklist

**Status: NOT READY / NOT DEPLOYED.** The owner has authorized a diagnostic-only production Worker deployment on December 11, 2026; this does not authorize database migrations, setup/account creation, public exposure, or any other production change. The local development/testing checkpoint is accepted and considered stable. Remaining items below are factual production-readiness work, not approval gates that can be waived by editing this checklist.

## Short release checklist (evidence checked December 11, 2026)

This is the concise status for the five requested release gates. `[x]` means verified complete; `[ ]` means still required or not verified. A successful local build does not authorize deployment.

1. **Verify production database and prepare/rehearse seed-free migration**
   - [x] Verify configured/live production D1 identity and inspect schema objects/migration-ledger presence read-only (December 11, 2026): `adk-ims-production`, UUID `e2210906-2501-4082-80e5-714b2ba43834`; zero application tables/schema objects and no `d1_migrations` table. No application rows were read; no production state changed.
   - [x] Owner decisions 1–9 recorded December 11, 2026; seed-free candidate `migrations/production/0001_production_baseline.sql` authored. The correction/reversal candidate `0002_stock_transaction_adjustments.sql` was added December 18, 2026. Both remain candidates, not production-approved SQL.
   - [x] Candidate `0001` SQL export/import rehearsed between isolated non-production D1s December 11, 2026. Candidate `0002` was later applied on disposable local D1 only; the combined candidate has not had an export/import rehearsal. This is not populated-data recovery or native Time Travel proof.
   - [ ] Review/approve exact candidate contract and migration manifest; verify whether application implementation meets it.
   - [x] Earlier local-migration rehearsal remains separate evidence only; candidate-specific rehearsal details are in `PRODUCTION_MIGRATION_PLAN.md`.
   - [x] Production migration source is isolated at `migrations/production`; local seed `0002_local_seed.sql` is excluded. This confirms exclusion only—not a ready or rehearsed migration.
2. **Make first-Admin setup owner-only before public exposure**
   - [ ] Keep the production Worker and all public URLs inaccessible until owner setup is complete; verify `workers.dev`, preview/version, deployment, and custom-domain exposure.
   - [ ] Owner creates the first Admin; verify setup status is complete and a second setup attempt is rejected.
   - [ ] Approve the post-setup exposure policy. Zero Trust is not required, but an owner-only setup path must be verified; a public-first setup window is not acceptable.
3. **Run production build and tests**
   - [x] `npm.cmd run build:production` — passed on December 11, 2026; TypeScript and Vite production builds completed.
   - [x] `npm.cmd run lint` — completed with 0 errors and 2 React warnings in `src/App.tsx`.
   - [ ] Automated application test suite — not configured as an npm script; add/run appropriate tests or document and perform an approved manual test plan before release.
   - [ ] Run local integration and critical browser workflow tests against isolated test data.
4. **Verify target and recovery plan; approve exact deployment**
   - [x] Local production build config targets Worker `adk-stock-management-production` and D1 `adk-ims-production` / `e2210906-2501-4082-80e5-714b2ba43834`; local Wrangler production dry-run completed without upload (per recorded preflight).
   - [x] Verify live production D1 resource identity read-only on December 11, 2026; hostname and Worker exposure settings remain unverified.
   - [ ] Verify recovery plan and migration-compatible rollback/forward-fix path.
    - [x] Owner authorized a diagnostic-only Worker deployment to `adk-stock-management-production` on December 11, 2026. This approval is narrowly scoped and does not authorize production D1 migration/write, Admin setup, route/domain exposure, or subsequent deployments.
5. **Deploy and smoke-test sign-in and main workflows**
   - [ ] Deploy the approved artifact to the approved production target.
   - [ ] Verify sign-in, Admin/Member access boundaries, and core inventory/request workflows against production.
   - [ ] Review logs and data-integrity checks; record release outcome.

**Current release status: NOT READY.** Owner schema decisions are recorded; candidate baseline and schema-only SQL export/import rehearsal are complete on isolated D1. Production migration approval, populated-data recovery assurance, native recovery verification (if required), owner-only first-admin implementation, Worker compatibility, final target/exposure, and application smoke tests remain incomplete. The owner authorized a narrowly scoped diagnostic Worker deployment on December 11, 2026; it has not been performed. That authorization does not clear these readiness items or permit migration, account setup, or public exposure.

### Production D1 configuration and read-only verification — December 11, 2026

- [x] Wrangler production configuration and live D1 identity match: `adk-ims-production`, UUID `e2210906-2501-4082-80e5-714b2ba43834`.
- [x] Cloudflare database metadata reports zero tables; read-only `sqlite_schema` query returned no application schema objects; separate read-only query confirmed no `d1_migrations` table.
- [ ] This verifies current schema absence only; it does **not** approve or define the required production schema. Resolve provisional product/schema decisions, then design and review a seed-free production baseline.
- [x] No application rows were read; no production data/schema was changed during verification.

## Exact ADK IMS production target
- [x] Create the dedicated ADK IMS D1 using `npx wrangler d1 create adk-ims-production`; UUID returned: `e2210906-2501-4082-80e5-714b2ba43834`.
- [x] Set `wrangler.jsonc` → `env.production.d1_databases[0].database_id` to the returned ADK IMS UUID; top-level local prototype binding is unchanged.
- [x] Verify production D1 identity, application schema absence, and migration-ledger absence via authorized read-only inspection (December 11, 2026); see evidence above. This does not approve a schema or migration.
- [ ] Verify the production Worker `adk-stock-management-production` exists, is in the expected account, and has the intended access/exposure configuration.
- [ ] Domain: none configured. Decide separately whether to use `workers.dev` or provide and verify the exact Cloudflare custom domain.

## Target and configuration
- [x] Live production D1 name/UUID matches configured target (read-only verification December 11, 2026). [ ] Owner verifies Cloudflare account, Worker, domain, and remaining environment identities.
- [ ] Record the exact Cloudflare account; verify production Worker `adk-stock-management-production` identity; decide and record the chosen `workers.dev` hostname or custom domain.
- [ ] Local, staging, and production bindings are distinct; the placeholder D1 ID is not used as a target.
- [x] Production `env.production` config explicitly binds `DB` to the newly created ADK IMS production D1 name and UUID; no placeholder remains.
- [ ] Intended `workers.dev` exposure vs. custom domain/route is decided and explicitly configured.
- [ ] Least-privilege secrets and environment configuration are reviewed without committing values.
- [ ] HTTPS, cookie attributes, CORS/origin policy, logging, and alerting are verified for the target.

### Production build selection (local preflight only)
- [x] `npm run build:production` builds with `CLOUDFLARE_ENV=production` (verified locally).
- [ ] Use `npm run deploy:production` only after separate deployment approval; it repeats the production build and deploys with the production environment selected.
- [x] Local build output `dist/adk_stock_management/wrangler.json` records `targetEnvironment: production`, Worker `adk-stock-management-production`, and D1 `adk-ims-production` / `e2210906-2501-4082-80e5-714b2ba43834`.
- [x] Local Wrangler `deploy --dry-run --env production` completed without upload and displayed `env.DB (adk-ims-production)`.
- [ ] Never use the generic `npm run deploy` script for production; it does not select the production environment.

## Database and recovery
- [x] With authorized read-only access, verified exact live D1 identity, schema-object absence, and migration-ledger absence on December 11, 2026. No application rows were read.
   - [x] Resolve owner decisions listed in `PRODUCTION_MIGRATION_PLAN.md` and prepare candidate contract.
   - [ ] Reconcile Worker requirements against candidate schema; close self-approval and owner-only one-time bootstrap gaps, and verify the implemented correction/reversal workflow against the final candidate schema before release.
- [ ] Forward migration reviewed against a copy/isolated target; data-preservation checks defined.
- [ ] Backup/recovery method, retention, RPO/RTO, and access controls agreed.
- [ ] Restore rehearsal and post-restore integrity checks documented for the recovery method explicitly selected by the owner.
- [x] Isolated Cloudflare D1 SQL export/import rehearsal completed December 11, 2026; restored schema, migration ledger, and foreign-key integrity verified. Native Time Travel restore remains unverified (permission unavailable); this evidence does not establish production recovery readiness.
- [ ] Database owner/reviewer accepts schema comparison and recovery evidence.

### Seed-free production migration policy
- [x] Exclude `migrations/0002_local_seed.sql` and all sample/demo inventory from production: production Wrangler config uses the isolated `migrations/production` directory, currently with no SQL migrations.
- [ ] Do not assume migrations `0001` or `0003`–`0010` are production-ready: several are explicitly local-development migrations, and `0007`/`0008` rebuild and replace tables.
- [x] Confirmed target identity, schema-object absence, and migration-ledger absence via authorized read-only inspection on December 11, 2026.
- [ ] Approve the production schema contract and a seed-free migration sequence/manifest. The review-only proposal is in `PRODUCTION_MIGRATION_PLAN.md`; no migration SQL is present or approved.
- [x] Applied the existing nine schema-only migrations on isolated non-production Cloudflare D1 and verified migration history/schema/integrity on December 11, 2026. This is a rehearsal of current local migrations, not an approved or production-ready sequence.
   - [x] Author and rehearse exact seed-free candidate baseline and SQL export/import on isolated non-production D1.
   - [ ] Review candidate negative constraints/application invariants and accept recovery objectives; no production write without separate explicit authorization.

## Application and security
- [ ] Release candidate build, lint, automated tests, and local integration tests reviewed.
- [ ] Receipt/issue approval and insufficient-stock atomicity verified in isolated test resources.
- [ ] Cross-origin mutation and disabled-account session revocation verified in isolated test resources.
- [ ] Browser critical journeys and responsive behavior verified.
- [ ] Large bundle chunk attributed and optimization decision measured or explicitly accepted.
- [ ] Known warnings and limitations accepted by the release owner.
- [ ] Security and integration review findings are resolved or explicitly accepted with mitigation/owner.
- [ ] `/api/health` no longer reports `local-d1-prototype` in a production deployment, and health checks have defined expected behavior.
- [x] First-admin approach selected: operational access gate; do not add a bootstrap-secret code change at this time.
- [ ] Before the intended owner completes first-admin setup, explicitly prevent public access to the production Worker and version-preview URLs. A missing route alone is not sufficient: Cloudflare documents `workers_dev` as defaulting to `true` when no route is configured, and preview URLs follow the workers.dev setting unless explicitly configured.
- [ ] Operational admin setup path — before any public route is enabled:
    1. Set a high-entropy, temporary `ADMIN_SETUP_KEY` as a Cloudflare Worker **Secret Text** for production. Never place the Admin email/password in Variables or source control.
    2. Keep the production Worker and preview/version URLs owner-restricted until setup is complete; a setup key is an additional gate, not a replacement for restricting exposure.
    3. Owner opens the setup URL and enters the setup key, display name, email, and Admin password (6–128 characters). The key is sent in `X-Admin-Setup-Key`; the Worker conditionally inserts the first Admin only if none exists, then issues a server-managed session cookie.
    4. Verify `GET /api/auth/setup-status` returns `setupRequired: false`, and a second setup attempt is denied. Remove the temporary setup secret after success and verify login still works.
    5. Owner provisions initial Member accounts through `POST /api/auth/members` (Admin-only). Members can then sign in at `POST /api/auth/login`.
    6. Review and explicitly approve the post-setup public/private access policy before enabling any public route. Do not deploy publicly until this review is complete.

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

## Deployment scope and remaining stop conditions

- [x] Owner explicitly authorized a diagnostic-only Worker deployment to `adk-stock-management-production` on December 11, 2026.
- [ ] Before using that authorization, reconcile the local `worker/index.ts` change and run the production build, lint, and diff checks successfully.
- [ ] Verify the Cloudflare account and deployed Worker identity with available authorized access. Current Cloudflare API architecture lookup was denied (403); do not infer successful identity verification from that failed request.
- [ ] After a diagnostic deployment only, verify the deployed version and inspect its setup failure diagnostic. Do not repeat setup without reviewing the failure and confirming no partial account was created.
- [ ] Production D1 migrations/writes, first-Admin creation, public routing/domain exposure, and any non-diagnostic deployment remain unauthorized and blocked pending their own readiness review and explicit scope approval.

The narrow diagnostic deployment authorization is recorded; it does not waive factual safety checks or convert incomplete work into completed work. No database write or migration is authorized by this checklist.
