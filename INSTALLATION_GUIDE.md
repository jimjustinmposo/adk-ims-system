# Local Installation Guide

This guide is for the local development prototype only. It does not configure a remote Cloudflare account or production database.

## Requirements

- Node.js and npm compatible with the versions required by `package-lock.json` and the installed Wrangler/Vite toolchain.
- Dependencies installed from the lockfile with `npm ci`.

## Install and run

From the repository root:

```sh
npm ci
npm run db:migrate:local
npm run db:seed:local
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). The Vite Cloudflare plugin runs the Worker application with the configured local D1 binding. Do not use `npm run deploy` as a local startup command.

The seed command is intended for disposable local data only. It inserts sample inventory using conflict-safe inserts; it is not a production seed procedure. To inspect local D1, use `npm exec wrangler -- d1 execute adk-stockroom-local --local --command="SELECT name, type FROM sqlite_master WHERE type IN ('table','index','trigger') ORDER BY type, name"`.

## Local reset and data safety

Wrangler's local database files are under the ignored `.wrangler/` directory. Before deleting or replacing local data, stop the dev server and make a copy of the local state if it matters. Do not point these instructions at a remote database. Local migration and seed success does not prove compatibility with any production schema.

## Checks

Use the repository scripts in `package.json`:

```sh
npm run lint
npm run build:local
```

`npm run build` selects the Cloudflare `production` environment so Workers Builds can package the production Worker and D1 binding. Use `npm run build:local` when you specifically need a build using the default local prototype binding. The build command does not deploy or run migrations.

The owner reports personally testing the core workflow locally. Automated browser coverage and several security/inventory edge cases remain follow-up items; see `TESTING_REPORT.md`.