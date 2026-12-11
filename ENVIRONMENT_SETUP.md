# Environment Setup

## Local prototype

The current `wrangler.jsonc` binds `DB` to the local prototype database named `adk-stockroom-local` and a placeholder database ID. Local migrations use the `migrations/` directory. The repository ignores `.wrangler/` and `.dev.vars*`; do not commit credentials or production data.

Current setup does not define named staging or production environments. Do not replace the placeholder with an actual database ID or add production bindings as part of local setup.

## Secrets and configuration

No secret values belong in this document, source control, browser bundles, or logs. If a future approved deployment needs secrets, record only secret names and configure values through the provider's secret management interface after the owner verifies the exact target and access policy. The current Phase 4 approval does not authorize setting production secrets.

## Environment separation requirements before release

1. Verify the Cloudflare account and exact database identity with the owner.
2. Keep local, test/staging, and production D1 bindings distinct; never use production data in local testing.
3. Add an explicit Wrangler environment only after its target database is provisioned and separately approved.
4. Review environment-specific variables, cookies/security behavior, logging, and observability before any release.
5. Never run a command with remote/production effects as a substitute for a local command.

## Production environment proposal (not yet configured)
ADK IMS production is configured as a distinct named Wrangler environment. The top-level `DB` binding (`adk-stockroom-local`) remains the local prototype. The production binding is separately named `adk-ims-production` and uses the explicit marker `REPLACE-WITH-ADK-IMS-PRODUCTION-D1-UUID` in `wrangler.jsonc` until the dedicated ADK IMS D1 is created. Replace that marker only with the UUID returned by `npx wrangler d1 create adk-ims-production`.

Do not use another project's Worker or D1 ID. The production Worker script name is `adk-stock-management-production`; the custom domain/route remains undecided and is not required to define this environment. Cloudflare named-environment resource bindings must be explicitly declared in the environment. See `DEPLOYMENT_GUIDE.md` for the create and approval-gated remote migration commands.
Proposed release identity remains: current top-level Worker name `adk-stock-management`; verify intended account and effective production script name (expected named script convention: `adk-stock-management-production`) before use. The custom domain is undecided. See `DEPLOYMENT_GUIDE.md` for the target-specific config sketch and staged release plan.

## Configuration validation matrix (future target review)

Compare each environment explicitly and record evidence without revealing secret values:

| Setting | Local | Test/staging | Production review required |
|---|---|---|---|
| Worker name/environment | `adk-stock-management` local dev | Not configured/verified | Owner-confirm exact target |
| D1 binding | `DB` → local `adk-stockroom-local` | Not configured/verified | Distinct verified database ID; placeholder must not be reused |
| Migration directory | `migrations/` | Not configured/verified | Reviewed target-compatible migration history |
| Secrets | No production values | Not configured/verified | Secret names, owner, least-privilege scope and rotation documented; values provider-managed |
| Origin/domain and cookie policy | Local dev behavior | Not configured/verified | HTTPS origin, cookie, CSRF/CORS and session policy tested |
| Observability | Wrangler config enables observability | Not configured/verified | Retention, redaction, alerts, and responders reviewed |

No application environment variable reads, R2 bindings, or application secrets were found in the reviewed source/config at this checkpoint. The only runtime binding referenced by the Worker is D1 `DB`. This finding is scoped to the inspected current code; repeat search/review against the release candidate.

Do not fill production identifiers or values into this file until the owner authorizes a configuration review and provides the verified target details through an appropriate secure channel.

No remote account or binding was inspected or changed for this guide.