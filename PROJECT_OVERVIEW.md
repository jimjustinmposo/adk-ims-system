# Project Overview — Stock Management System

**Status:** Phase 1 architecture draft updated with confirmed Member approval workflow. Requires owner review and explicit approval before Phase 2.

## Purpose
Provide a stockroom application for approved items, suppliers, batches, expiry dates, receipts, issues, and an auditable inventory movement history.

## Users
- **Admin:** signs in, manages Member accounts, views inventory, and reviews Member submissions.
- **Member:** signs in, views approved inventory and reports, and submits new-record or revision requests for Admin review.

## MVP modules
Sign-in and sessions; dashboard; item catalogue; supplier directory; receipt and issue request forms; Admin review queue; Member request history; movement/expiry/stock reports; Admin-only Access Control and account management.

## Core workflow and success outcome
A Member submits a record request. The request remains pending and does not affect approved catalogue data or stock until an Admin approves it. A decline retains history and permits revision/resubmission. An authorized Admin decision produces an auditable result. Receipts and issues update batch balances and immutable ledger movements consistently; issues are revalidated and allocated FEFO at approval time.

## Technology direction
Owner-selected Cloudflare Workers and D1, using the existing TypeScript/React/Vite/Hono scaffold subject to verification during implementation. A supplied database screenshot indicates existing products, batches, movements, transactions, suppliers, and trigger objects, but actual DDL and trigger SQL are unknown. Inspect and reconcile them before any migration or write. Keep development on isolated local D1 until remote configuration is verified and separately approved.

## Confirmed decisions
- Single company and one stock location for MVP.
- Quantities are whole numbers; stock issue must not create negative balances.
- Issue allocation uses FEFO among eligible stock.
- Admin manages Member accounts and approves or declines Member submissions.
- Members may submit item, supplier, receipt, and issue records; submissions require Admin approval before taking effect.
- A Member may revise and resubmit a declined request.
- Members may view approved inventory and reports, but cannot directly edit or delete approved records.
- Posted movement history is not directly edited/deleted; corrections use an audited compensating flow.
- Report dates display DD-MM-YYYY in Asia/Dubai; item and stock report exports are in scope.

## Assumptions / open policy decisions
- Admin may directly perform inventory administration; only Member-originated requests require review (user clarified: “all the addition of record need to be approve or decline by admin” in response to whether Members may add items/suppliers. Resolve this apparent distinction: recommended interpretation is **all Member-submitted additions require review; Admin-originated additions may be direct**).
- Pending issues do not reserve stock; Admin approval rechecks stock and FEFO eligibility. If unavailable then, do not partially approve or change stock.
- By default Members see their own submissions only, and Admins cannot approve their own submission; owner confirmation is needed.
- Decide whether decline notes are mandatory and define secure account bootstrap and password reset procedures.
- Confirm expiry-less/expired stock policy, report date/filter details, and supported browser matrix during Phase 1 review/implementation preparation.

## Non-goals for MVP
Purchasing and payments, accounting, transfers/multiple locations, barcode scanning, external integrations, native mobile apps, and automated email alerts unless separately approved.

## Approval gate
All Phase 1 documents are planning drafts. Do not implement Phase 2 until the owner explicitly approves the complete blueprint.