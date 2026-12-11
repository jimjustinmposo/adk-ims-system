# React + TypeScript + Vite

## Item location and opening balances

New items have an optional **Store / location** and a nonnegative whole-number
**Opening balance**. Opening balance is captured only at item creation and is
not an editable stock adjustment. For Members, these values are held in the
pending item request and applied only after Admin approval.

Opening stock is stored as a no-expiry batch with supplier batch label
`OPENING BALANCE` and an immutable `RECEIVED` movement. Its transaction reference
is `OPENING:<item-code>`, which distinguishes it from a supplier receipt in the
movement ledger and exports. This uses the current immutable movement enum
without rebuilding stock history. Dated eligible batches are issued in FEFO
order; opening stock is allocated only after those batches. Expired dated stock
remains ineligible.

Migration `0009_item_location_opening_balance.sql` adds the product fields with
existing values defaulted to `NULL` location and zero opening balance. It does
not reclassify any existing batch, movement, or transaction. Apply locally with:

```sh
npm run db:migrate:local
```

Do not apply to a remote/production database without separate review, backup,
and explicit authorization.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
"# adk-ims-system" 
