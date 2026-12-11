# Backup and Recovery Plan

## Current status

No remote/production database backup has been created or restored in this project work. Backup retention, recovery point objective (RPO), recovery time objective (RTO), and restore authorization are not yet set. Do not claim production recoverability until these are agreed and tested.

## Before production data is accepted

- Confirm the exact database and supported provider recovery features for that database.
- Agree RPO/RTO, retention, backup schedule, encryption/access controls, and accountable operators.
- Identify whether recovery is point-in-time restore, export/import, or another supported mechanism; verify current provider documentation and the actual database class/version.
- Run a restore rehearsal into a separate non-production database. Validate schema, migration state, row counts and application-level invariants without copying unnecessary sensitive data.
- Document evidence, duration, gaps, and the exact safe recovery steps. Restrict backup access and retention; never store exported records in the repository.
- Repeat the rehearsal periodically and after material schema or provider changes.

## Backup/restore rehearsal acceptance evidence

The production-readiness review must record: verified database identity and class/version; chosen provider-supported recovery mechanism; backup timestamp/retention and access model; restore target isolated from production; start/end times; migration state; foreign-key and stock-ledger invariant results; application smoke-test results; identified data-loss window; and reviewer/owner acceptance. Do not include exported rows, passwords, tokens, or backup contents in the report. A checklist alone is not a completed restore rehearsal.

## Incident/release recovery sequence

1. Stop further deployment or migration activity and preserve relevant redacted diagnostics.
2. Determine whether the incident is application-only, schema-related, or data-integrity-related; do not guess.
3. Confirm the target identity and last known good release/schema state.
4. Choose the rehearsed compatible application rollback, forward fix, or data restore path. Data restore needs explicit approval and may discard newer valid changes.
5. Verify authentication, critical inventory invariants, balances, movement history, and audit history before reopening use.
6. Record actions and follow-up remediation without secrets or raw personal/inventory data.

No production backup, export, restore, or recovery action is authorized by the current task.