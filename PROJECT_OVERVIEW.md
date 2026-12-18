# Project Overview — Stock Management System

**Status:** Project blueprint updated: Members post normal receipts/issues directly; approval remains for configured request types.

## Purpose
Provide a stockroom application for approved items, suppliers, batches, expiry dates, receipts, issues, and an auditable inventory movement history.

## Users
- **Admin:** signs in, manages Member accounts, views inventory, and reviews Member submissions.
- **Member:** signs in, views shared inventory and reports, posts normal receipts/issues directly, and submits approval-gated requests such as item additions.

## MVP modules
Sign-in and sessions; dashboard; item catalogue; supplier directory; direct receipt and issue forms; approval queue for other request types; Member request history; movement/expiry/stock reports; Admin-only Access Control and account management.

## Core workflow and success outcome
Members and Admins post normal receipts/issues directly. Authenticated postings update batch balances and immutable ledger movements atomically; issues validate eligible stock and allocate FEFO. Admins monitor the movement ledger. Other configured approval-gated requests remain pending until Admin decision; decisions retain an auditable history.

## Technology direction
Owner-selected Cloudflare Workers and D1, using the existing TypeScript/React/Vite/Hono scaffold subject to verification during implementation. A supplied database screenshot indicates existing products, batches, movements, transactions, suppliers, and trigger objects, but actual DDL and trigger SQL are unknown. Inspect and reconcile them before any migration or write. Keep development on isolated local D1 until remote configuration is verified and separately approved.

## Confirmed decisions
- Single company and one stock location for MVP.
- Quantities are whole numbers; stock issue must not create negative balances.
- Issue allocation uses FEFO among eligible stock.
- Admin manages Member accounts and approves or declines Member submissions.
- Members may post normal receipts/issues directly; approval remains for configured request types such as item requests.
- A Member may revise and resubmit a declined request.
- Members may view approved inventory and reports, but cannot directly edit or delete approved records.
- Posted movement history is not directly edited/deleted; corrections use an audited compensating flow.
- Report dates display DD-MM-YYYY in Asia/Dubai; item and stock report exports are in scope.

## Assumptions / open policy decisions
- Admin may directly perform inventory administration; only Member-originated requests require review (user clarified: “all the addition of record need to be approve or decline by admin” in response to whether Members may add items/suppliers. Resolve this apparent distinction: recommended interpretation is **all Member-submitted additions require review; Admin-originated additions may be direct**).
- Pending issues do not reserve stock; Admin approval rechecks stock and FEFO eligibility. If unavailable then, do not partially approve or change stock.
- Members see their own submissions only by default; self-approval policy and request visibility remain review items.
- Define decline-note and secure account recovery policies.
- Confirm expiry-less/expired stock policy, report date/filter details, and supported browser matrix during implementation review.

## Non-goals for MVP
Purchasing and payments, accounting, transfers/multiple locations, barcode scanning, external integrations, native mobile apps, and automated email alerts unless separately approved.

## Approval gate
All Phase 1 documents are planning drafts. Do not implement Phase 2 until the owner explicitly approves the complete blueprint.