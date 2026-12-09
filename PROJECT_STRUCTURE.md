# Proposed Project Structure

**Status:** Target logical modules for the existing React/Vite/Hono/Workers scaffold. Adapt to existing repository structure in Phase 2; not a mandate to reorganize without need.

```text
adk-stock-management/
├── src/                   # React UI (existing)
│   ├── auth/              # sign-in/session state and protected views
│   ├── features/          # requests, review, items, suppliers, inventory, reports
│   ├── components/        # shared accessible controls, tables, shell
│   └── styles/            # existing stylesheet/design tokens
├── worker/                # Hono routes (existing); keep domain/auth logic server-side
│   ├── auth/              # session resolution and authentication
│   ├── authorization/     # role/ownership checks
│   ├── requests/          # revisions, decisions, approval application
│   ├── inventory/         # receipt/issue rules and approved balances
│   └── reports/           # authorized approved-data queries/exports
├── migrations/            # forward-only D1 migrations, local/test verified
├── tests/                 # Worker/API, D1 integration, permissions and workflow tests
├── public/
├── docs/                  # operations/API/testing notes as added
└── .dev.vars.example      # variable names only; no secret values
```

Keep domain rules outside visual components; keep D1 access on the Worker. Treat this as a logical target: inspect and preserve the current scaffold; split files only when this materially improves maintainability. Never put credentials or database client code in browser modules.