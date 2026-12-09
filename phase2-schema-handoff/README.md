# Phase 2 schema handoff — schema only, no records

This folder contains a read-only SQL query to retrieve the existing D1 table, index, and trigger definitions needed before authentication and approval migrations are designed. If you are under 18, ask a parent/guardian or the database owner to run the schema check and review what is safe to share. Do not sign in to provider accounts or handle production credentials on someone else's behalf.

## Safest option: Cloudflare Dashboard

1. Sign in to Cloudflare yourself and open the **existing production D1 database** in the dashboard. Verify its account, database name, and database ID from your own dashboard before running anything.
2. Open that database's SQL Console.
3. Open `schema-only.sql` from this folder and run it in the console.
4. Confirm the query is a `SELECT` and only returns SQLite schema metadata. It does not select application rows or change the database.
5. Download/copy the complete result, including `type`, `name`, and `sql` for every returned row, into a `.sql` or `.txt` file. Review it to ensure it contains DDL only, not `INSERT` statements or actual inventory/account records.
6. Send that schema-only file back for review. Do not send API tokens, passwords, cookies, `.dev.vars`, or database records.

## Local prototype status

The application's separate Wrangler local D1 database was initialized from `migrations/0001_local_inventory.sql` and `migrations/0002_local_seed.sql` only. That is not proof of the existing remote schema and must not be used as its replacement. No remote D1 database was queried, migrated, seeded, or changed.

## Why implementation is paused

The app currently has no real sign-in or server-side authorization. Until the supplied schema and trigger definitions are inspected, adding login, account creation, or request approval migrations could conflict with an existing account table or stock triggers. Do not use the prototype for real inventory data.