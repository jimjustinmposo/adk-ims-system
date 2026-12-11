# Deployment Guide (Approval-Gated)

## Status and authorization boundary

The application has **not** been fully production-verified. On December 11, 2026, the owner authorized one narrowly scoped diagnostic-only Worker deployment to `adk-stock-management-production`, solely to expose a sanitized stage/error category for the Admin setup failure. The authorization does not include D1 migrations or writes, Admin account setup, route/domain changes, or any later deployment. The top-level Wrangler D1 binding remains the local prototype; the named production environment has its own D1 binding. Keep these scopes distinct.

## Dedicated ADK IMS production D1

The production database name is `adk-ims-production`. It was created in the connected Cloudflare account on **December 11, 2026**. The returned UUID is `e2210906-2501-4082-80e5-714b2ba43834`; read-only lookup confirmed the same name and UUID, with zero tables. It is a new ADK IMS D1 resource and was created independently, not by using or modifying another project's resources.

```powershell
npx wrangler d1 create adk-ims-production
```

**Already executed with approval.** Cloudflare returned the UUID shown above. Do not rerun this create command; the database exists.

**Production binding is now updated:** `wrangler.jsonc`  ->  `env.production.d1_databases[0].database_id` contains `e2210906-2501-4082-80e5-714b2ba43834`. The top-level local prototype ID remains unchanged. The production script name is `adk-stock-management-production`; it is separate from any other project's Worker. No production domain/route has been configured; that can be decided separately.

### ADK IMS production migration commands (review before running)

From the repository root, first inspect the remote target's migration state:

```powershell
npx wrangler d1 migrations list DB --env production --remote
```

After reviewing the target and pending migrations, apply the ADK IMS migrations:

```powershell
npx wrangler d1 migrations apply DB --env production --remote
```

The `DB` argument selects the configured production binding. The `--env production --remote` flags are critical: they select the explicitly configured ADK IMS production D1 and remote execution. Verify the selected database identity and inspect pending migrations before applying. Applying migrations changes the remote database. These commands are documented for a later approved operation; they have **not** been run.

Local prototype migrations remain separate:

```powershell
npm run db:migrate:local
```

Do not use local-only or default-environment migration commands as substitutes for verifying the production target.

## Production deployment plan

### Verified inventory and exact target names

- **Current configured Worker name:** `adk-stock-management`. Verify that this is also the desired production script name and in the intended Cloudflare account before cutover. With Wrangler's named environment, the deployed script will generally use the environment suffix (`adk-stock-management-production`); confirm the effective script name from the pinned Wrangler dry-run before any deployment.
- **D1:** the connected account's read-only inventory returned one database named `dogtrack`, UUID `fa4ea698-f2d4-40fc-a56b-dcdc9bb70a7c`, marked `production`, and showing 0 tables. This does **not** establish that it belongs to ADK IMS. Read-only schema/migration-history inspection was denied by the Cloudflare API, and no remote Wrangler query was made against this unconfirmed target. Do not bind or migrate it until the owner verifies its identity and authorization.
- **Custom domain:** none verified/configured. Choose `workers.dev` or provide an exact custom domain in a Cloudflare-managed zone. For a custom domain, verify the exact hostname and zone before adding a Wrangler `routes` entry.
- **Other resources:** current code uses D1 only; no R2 resource is indicated by the inspected application code.

### Production release sequence

1. Confirm the Cloudflare account, effective Worker script name, intended D1 database name/UUID, and `workers.dev` versus exact custom domain with the owner.
2. Obtain appropriate read-only access and verify target database identity, actual schema, trigger/index state, and D1 migration history. Reconcile these with local migrations `0001`–`0010`; do not assume local history equals remote state.
3. Establish an isolated non-production database and rehearse forward migration, backup/export, restore, and integrity checks. Agree recovery owner, RPO/RTO, and stop conditions.
4. Review security and operations gates in `PRODUCTION_CHECKLIST.md` (including bootstrap, authorization/CSRF, session revocation, monitoring, and backup evidence).
5. After target details are verified, configure `env.production` explicitly. Named-environment D1 bindings are non-inheritable, so its binding must declare its own database name and ID.
6. Regenerate Worker types, run lint/build/tests and an environment-specific dry-run. Review the exact diff, emitted script/environment name, bindings, and route.
7. For the diagnostic-only deployment, the owner has authorized the named Worker target and diagnostic scope on December 11, 2026. Verify the effective config, run release checks, build a dry-run artifact, and deploy only this diagnostic Worker change. This authorization is not for production migration/write, account setup, routing/exposure changes, or a general release. Those actions require their own readiness review and explicit scope.

### Target-specific Wrangler change (do not apply with unresolved values)

Current top-level D1 remains the local prototype. After the owner supplies a verified production database name and UUID, add this explicit binding under the root `env` object. This intentionally omits `routes` until a domain is selected:

```jsonc
"env": {
  "production": {
    "name": "adk-stock-management-production",
    "d1_databases": [
      {
        "binding": "DB",
        "database_name": "<OWNER-VERIFIED-PRODUCTION-D1-NAME>",
        "database_id": "<OWNER-VERIFIED-PRODUCTION-D1-UUID>",
        "migrations_dir": "migrations"
      }
    ]
    // For a verified custom hostname, add:
    // "routes": [{ "pattern": "<OWNER-VERIFIED-HOSTNAME>", "custom_domain": true }]
  }
}
```

These markers are documentation-only, invalid as deployable resource identifiers, and must never be used in a deployment. The sole discovered D1 resource is not presumed to be the target. Before any later apply/deploy, the exact production migration state must be verified with an authorized, explicitly targeted read-only operation.

## Configuration review (local repository only)

- **Worker:** `adk-stock-management`; entry point `worker/index.ts`; compatibility date `2026-12-07`; Cloudflare Vite plugin builds the React assets and Worker.
- **Static assets:** SPA not-found handling is enabled. No explicit custom domain, route, or named production/staging environment is defined. `workers.dev` behavior is not explicitly configured; confirm intended exposure before first deployment.
- **D1:** binding `DB`, database name `adk-stockroom-local`, placeholder ID `00000000-0000-0000-0000-000000000001`, migration directory `migrations`. This is explicitly the local prototype and must never be used as the production database binding.
- **R2:** no application code uses an R2 binding and none is configured; no R2 resource is currently required by inspected code.
- **Environment variables:** no `import.meta.env`, `process.env`, Worker `env` variables, or Hono `c.env.var` accesses were found in application code. No `.env`, `.dev.vars`, or Wrangler TOML file was found in the workspace listing. `DB` is a platform binding, not an environment variable. No application secret is currently declared; review the deployed config and runtime requirements again before release.
- **Observability/source maps:** Wrangler enables observability and source-map upload. Confirm retention/access controls and that uploaded source maps are acceptable for the intended account.
- **Package scripts:** `npm run deploy` runs `npm run build && wrangler deploy` against the current Wrangler configuration; do not run it before production config and final approval are in place.

### Deployment blockers and risks identified

1. **Blocker — wrong database target:** checked-in `DB` points to the local prototype name and placeholder UUID. No verified production D1 target exists in configuration.
2. **Blocker — production environment/target not specified:** no staging/production Wrangler environment, account identity, Worker target, domain, or routing choice has been verified. Environment-specific bindings must be deliberately configured, not inherited by assumption.
3. **Blocker — schema and migration compatibility unknown:** migrations 0001–0010 are local-prototype history. The remote DDL, triggers, existing rows, and migration history are not verified. Do not apply these migrations remotely as-is.
4. **Security release blocker — bootstrap/session review remains:** the Worker has a public one-time Admin setup endpoint, no configured rate-limit binding/control is visible in this configuration, and the project has accepted additional authorization/CSRF/session-revocation checks as follow-up. Complete and review the security gate for the real HTTPS domain before production.
- **Health-check update:** `/api/health` now returns the neutral `persistence: "d1"`; it does not claim production database readiness or verify a DB query. Extend readiness checks deliberately if production monitoring needs a database connectivity signal.
6. **Operational blocker:** no production backup policy, restore rehearsal, monitoring/alert responders, or target-specific cutover/recovery evidence is established.
7. **Build/lint follow-ups:** current build emits a 477.19 kB extra client JS chunk; lint emits two React effect warnings. These are not configuration errors but need an owner decision or remediation in release review.

These findings are based on repository inspection and a dry-run only. No Cloudflare account or remote resource was queried.

### Resources required (future, exact IDs must be owner-verified)

| Resource/config | Current finding | Required before approved release |
|---|---|---|
| Workers script | Name `adk-stock-management` in local config | Confirm the account, final script/environment name, deployment owner, and workers.dev/custom-domain exposure |
| D1 database | Local `adk-stockroom-local`; placeholder UUID | Dedicated verified non-production and production D1 databases as approved; bind each environment's `DB` to its own correct database ID |
| R2 | Not used/configured | None required by current application code |
| Domain/route | None configured | Owner chooses workers.dev or verifies a domain/zone and exact routing; configure HTTPS and test cookie/origin behavior |
| Plain variables | No app variable reads found | None identified from current code; repeat review at release candidate |
| Secrets | None identified from current code/config | No values should be invented. If security review identifies a need, agree secret name/owner/scope and configure only after target-specific authorization |

## Exact commands for review (not executed against remote)

The first group was executed locally during preparation:

```powershell
npm.cmd exec wrangler -- --version
npm.cmd run build
npm.cmd run lint
npm.cmd exec wrangler -- deploy --dry-run --outdir .wrangler/deployment-preflight
```

The Wrangler dry-run completed with exit success, read the built `dist/client` assets, reported Worker bundle `104.64 KiB` (gzip `23.18 KiB`), and showed `env.DB` bound to `adk-stockroom-local`. It did not upload. Note: it used Wrangler's generated/redirected config from the Vite build; dry-run validates packaging/config shape, not live account identity, target schema, or runtime behavior.

After a production config with verified IDs is prepared and reviewed, the proposed sequence below still requires separate explicit approval before execution. Placeholders must be replaced only with owner-verified values; none is supplied in this repository:

```powershell
# Read-only inspection of the explicitly approved target/config; not run yet.
npm.cmd exec wrangler -- d1 migrations list <VERIFIED_PRODUCTION_D1_NAME> --remote --env production

# Migration is a remote database write; execute only after exact SQL/target/recovery approval.
npm.cmd exec wrangler -- d1 migrations apply <VERIFIED_PRODUCTION_D1_NAME> --remote --env production

# Deployment changes the Worker version/routing; execute only after final cutover approval.
npm.cmd exec wrangler -- deploy --env production
```

The exact deployment command may change after deciding whether custom-domain/routes are managed in Wrangler or the dashboard and after validating named-environment configuration. Do not run any command in the second block now. In particular, do not run `npm run deploy`, which targets the current default config.

## Required release review before any future deployment

1. Obtain separate explicit approval naming the Cloudflare account, Worker/environment, domain if applicable, and permitted operations.
2. Verify the target account, database, binding, and schema with the owner; do not use the checked-in placeholder ID as a target.
3. Reconcile remote schema and migration history against the intended release. Review exact SQL and migration ordering.
4. Verify backup/recovery availability and complete a restore rehearsal on an isolated non-production database.
5. Configure least-privilege provider secrets outside source control. Confirm no real secrets are embedded in client assets.
6. Run lockfile install, lint, build, available automated tests, and migration checks on the release candidate.
7. Produce a versioned artifact and release checklist with pre-change state, smoke tests, monitoring signals, stop conditions, and a recovery/forward-fix strategy.
8. Only after approval, deploy to the named non-production target first. Verify login, role boundaries, request lifecycle, receipt/issue ledger effects, reports, and error handling against disposable test data.
9. Production promotion requires its own explicit approval. Verify health and application logs after release; stop on unexpected errors or data-integrity differences.

## Cutover sequence and stop conditions

### Before the approved window

- Review the production schema comparison, exact migration SQL, and successful isolated-target migration/restore rehearsal.
- Record the exact account, Worker/environment, D1 database, domain, artifact identifier, migration identifiers, operators, approval, and communication/maintenance window.
- Capture the agreed pre-change recovery point using the verified provider mechanism. Verify the previous application artifact and migration-compatible recovery path are available.
- Freeze unrelated changes. Confirm environment variables and required secret names are present in the target without printing secret values.

### Ordered cutover

1. If approved, apply only the reviewed additive/compatible migration to the named target; check migration state and stop on any unexpected result.
2. Deploy the exact reviewed artifact to the explicitly approved environment.
3. Run health and smoke checks: sign-in/session status, Admin and Member permission boundaries, request submit/decline/revision/approval, receipt/issue ledger effects, stock balances, reports, and audit history.
4. Inspect redacted errors, latency/availability, and data-integrity signals. Do not accept a green health endpoint alone as business-workflow verification.
5. Stop traffic/promotion and invoke the reviewed recovery decision if a check fails or unexpected data changes appear. Do not repeatedly redeploy or restore over live data without an approved decision.
6. Record release artifact, migration state, test outcomes, monitoring window, incidents, and owner sign-off.

The cutover remains a future plan. The current instruction explicitly forbids production deployment until these activities are completed and reviewed; an additional explicit target/action approval is required before execution.

## Recovery principles

An application rollback does not undo committed database changes. Use only a rehearsed recovery plan compatible with the migration and target D1 recovery capabilities. For schema changes, a forward repair or compatible previous application version may be safer than restoring data. Never restore over live data without a specifically approved recovery action.

The diagnostic-only Worker deployment is authorized but has not yet been run. Do not invoke the repository's generic `npm run deploy`; it selects the default environment. Do not treat this narrow authorization as approval for production migrations, account setup, route/domain changes, or a subsequent general release. If validation reveals an unexpected target, binding, artifact, or data risk, stop and ask before any remote action.