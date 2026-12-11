# Fameverse Owner Command Center — security candidate

Owner and @admin use the existing Fameverse password sign-in and share the same authorization checks. The owner API candidate requires a remotely verified, confirmed Supabase account, one of the two designated Auth user UUIDs and a password-authenticated session, the authoritative `owner` role and one approved IP. It does not add a PIN, email code, password or separate login.

## Server gate and rollout prerequisites

- Set the server-only `OWNER_AUTH_USER_ID` and `ADMIN_AUTH_USER_ID` to the verified Auth UUIDs of Owner and @admin respectively. Set `OWNER_ALLOWED_IPS` to the single approved IP. Both APIs fail closed if either UUID is missing, malformed or duplicated, or the IP is invalid.
- A December 11 read-only join of Auth users, profiles and account roles confirmed both named accounts and their owner roles. Configure each environment privately and verify each account from the approved network before release.
- Both POST `/api/owner/control` and `/api/owner/console` independently require the Vercel-provided, unambiguous `x-vercel-forwarded-for` IP to match, same-origin HTTPS, a bearer JWT remotely verified by `auth.getUser(token)`, a confirmed email, a password entry in the verified JWT authentication-method record, either configured UUID, and the `account_roles` owner role. Trust in the forwarded header depends on the deployment's trusted edge rejecting or overwriting client-supplied values; this remains to be verified. Responses use no-store headers.
- The control endpoint provides an access decision and a limited finance summary. The console endpoint serves protected section reads and contains a separately gated execution path for a limited set of operations. Existing code conditionally uses a server-only service credential for that path; it must not be introduced, exposed or activated without separate COO/Owner approval. Configuration flags alone do not verify backend readiness.
- `/owner` currently serves a public SPA shell, and `/admin` and a genuine identity-conditional navigation HTTP 404 are not yet implemented. A client-side 404 display would not change the HTTP response status. A COO-approved server-readable existing-session design is required; do not describe the current state as fulfilling this requirement.
- These API checks do not create project-wide Supabase IP or identity restrictions. Existing and staged database grants, policies and RPCs require separate COO security review: direct requests may bypass this web gateway. Production policy state has not been inspected here.

## Verification and release

Mocked unit tests cover the configured identity, another account, revoked owner role, IP restrictions, missing and malformed configuration, and both gateway endpoints. They do not verify real session lifecycle, Vercel header behavior, deployed configuration, database grants or production access. Test those in an explicitly approved isolated environment, then obtain COO security verification, release authorization and Owner acceptance before any production deployment or merge. Never auto-approve a changed IP or guess a replacement identity.
