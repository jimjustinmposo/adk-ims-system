# API Documentation

The Worker API contract and implemented route notes are maintained in `API_SPECIFICATION.md`. That document is the current source for endpoint roles, response conventions, and known verification scope. It describes the local prototype contract; do not treat it as a production deployment or external-schema guarantee.

For local testing, start the app using `INSTALLATION_GUIDE.md` and use the same-origin `/api/...` endpoints through the running Vite/Cloudflare development environment. No public API URL or deployed OpenAPI endpoint has been verified. Do not expose local test accounts, session cookies, or sample credentials in tickets or documentation.

## Release documentation requirements

Before any deployment, update `API_SPECIFICATION.md` from the actual Worker routes, verify authentication/authorization behavior against the deployed candidate, and document the real base URL and environment-specific behavior. If OpenAPI is introduced, generate or validate it from the implementation rather than maintaining conflicting endpoint lists by hand.