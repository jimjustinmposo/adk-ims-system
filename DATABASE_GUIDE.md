# Database Guide

## Current state

The application uses Cloudflare D1 through the Worker binding `DB`. The checked-in migrations are local-prototype migrations `0001`–`0010`; several explicitly label themselves local development only. The configured Wrangler database name is `adk-stockroom-local`, with a placeholder-looking database ID. This is not verified production configuration. The local Phase 4 checkpoint is accepted: no migrations were pending, the read-only foreign-key check returned no violations, and inventory invariants checked locally were clean. The database design document describes intended relationships; it does not certify the schema of an external database. The local environment is stable for continued development/testing.

## Local schema operations

Apply pending migrations to local D1 only:

```sh
npm run db:migrate:local
```

Load the local sample inventory when needed:

```sh
npm run db:seed:local
```

Inspect applied migration state using Wrangler's local D1 migration/list commands, and inspect the schema using the local SQL command in `INSTALLATION_GUIDE.md`. Confirm the `--local` flag remains present before running any database command. Do not infer from a successful local command that remote DDL or triggers match.

## Migration policy

- Treat applied migrations as immutable history; add a reviewed forward migration rather than editing history.
- Review SQL and its effect on existing local fixture data before applying it.
- For production proposals, reconcile the complete target DDL, triggers, indexes, constraints, and history first, then produce target-specific SQL and validation queries.
- Define a recovery action for each migration. For destructive or non-reversible changes, require a verified recoverable backup and restore rehearsal before any approved release.
- Stop if target identity, schema, migration state, or backup readiness is uncertain.

## Production schema verification work plan

1. Before accessing any external target, obtain separate approval for the exact account/database and read-only inspection action. Confirm target identity through the owner-controlled provider dashboard; a placeholder Wrangler database ID is never a target.
2. Request a schema-only export containing table DDL, indexes, triggers, foreign keys/constraints, and migration history. Exclude application rows, secrets, and credentials unless specifically required and separately approved.
3. Compare the export against every application query and migration assumption, including legacy user/account tables, movement/disposal triggers, stock invariants, and approval/audit relationships. Record differences and impact.
4. If a change is required, produce a target-specific, forward-only migration, validation queries, compatibility window, and recovery/forward-fix procedure. Validate against an isolated non-production copy first.
5. Submit the reviewed target, exact SQL, expected changes, stop conditions, and recovery evidence for explicit approval before any write.

## Backup and recovery status

No backup or restore procedure has been exercised for a remote database. The project has no verified production backup policy or recovery-time/recovery-point objectives. Before production use, identify the actual D1 storage/recovery features available to the owner-verified database, retention and access controls, then conduct a documented restore rehearsal against an isolated non-production target. Do not rely on legacy snapshot tooling without confirming it applies to the database type/version.

For local development, stop the application before copying `.wrangler/` state and store any copy outside the repository. Never commit database files or real user/inventory records.

## No production operation authorized

This Phase 4 work does not authorize remote database inspection, backup/export, restore, migration, seed, or data mutation. Those operations require separate explicit approval identifying the exact database and operation.