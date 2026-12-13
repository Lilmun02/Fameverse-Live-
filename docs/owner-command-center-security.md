# Fameverse Owner Command Center — security candidate

Owner and @admin use the existing Fameverse password sign-in and share the same authorization checks. The owner API candidate requires a remotely verified, confirmed Supabase account, one of the two designated Auth user UUIDs and a password-authenticated session, the authoritative `owner` role and one approved IP. It does not add a PIN, email code, password or separate login.

## Server gate and rollout prerequisites

- Set the server-only `OWNER_AUTH_USER_ID` and `ADMIN_AUTH_USER_ID` to the verified Auth UUIDs of Owner and @admin respectively. Set `OWNER_ALLOWED_IPS` to the single approved IP. Both APIs fail closed if either UUID is missing, malformed or duplicated, or the IP is invalid.
- A December 11 read-only join of Auth users, profiles and account roles confirmed both named accounts and their owner roles. Configure each environment privately and verify each account from the approved network before release.
- Both POST `/api/owner/control` and `/api/owner/console` independently require the Vercel-provided, unambiguous `x-vercel-forwarded-for` IP to match, same-origin HTTPS, a bearer JWT remotely verified by `auth.getUser(token)`, a confirmed email, a password entry in the verified JWT authentication-method record, either configured UUID, and the `account_roles` owner role. Trust in the forwarded header depends on the deployment's trusted edge rejecting or overwriting client-supplied values; this remains to be verified. Responses use no-store headers.
- The control endpoint provides an access decision and a limited finance summary. The console endpoint serves protected section reads and contains a separately gated execution path for a limited set of operations. Existing code conditionally uses a server-only service credential for that path; it must not be introduced, exposed or activated without separate COO/Owner approval. Configuration flags alone do not verify backend readiness.
- On this branch, the private Admin Panel menu opens the existing password form with a fixed continuation to /admin. Both protected namespaces and their section routes use the server document handler. Navigation requires the five-minute HttpOnly cookie, current website session binding, live Auth session, exact identity, IP, role and recent password event. Denied navigation returns HTTP 404 with private no-store headers. Hosted routing and the session-status migration still require acceptance.
- These API checks do not create project-wide Supabase IP or identity restrictions. Existing and staged database grants, policies and RPCs require separate COO security review: direct requests may bypass this web gateway. Production policy state has not been inspected here.

## Verification and release

Mocked unit tests cover the configured identity, another account, revoked owner role, IP restrictions, missing and malformed configuration, and both gateway endpoints. They do not verify real session lifecycle, Vercel header behavior, deployed configuration, database grants or production access. Test those in an explicitly approved isolated environment, then obtain COO security verification, release authorization and Owner acceptance before any production deployment or merge. Never auto-approve a changed IP or guess a replacement identity.


## Test coin issuance

The owner grant ledger and its service-only RPC are in 20261212000002_owner_test_coin_ledger.sql. The database owner must populate both principal slots with verified Auth UUIDs. The web gateway requires the same two server-configured IDs. The isolated ledger records the actor, recipient, reason, amount, command key and time. No grant calls checkout, transfers, creator earnings, the public wallet or competitive rankings. Integration with QA gift consumption is outside the issuance path.

The Gifts & Coins form requires confirmation and saves only the pending command UUID in session storage. After a lost response or reload, Check pending grant looks up the authenticated actor's committed issuance. An absent receipt leaves the outcome unconfirmed. Resubmitting the same grant with the same key cannot issue a second credit. The server-only activation flag is FAMEVERSE_OWNER_TEST_COINS_ENABLED=audited-v1. Deployment, principal provisioning, legacy permission review and owner acceptance remain pending.

Run the isolated database regression with node tests/database/owner-access-and-grants.mjs followed by the absolute path to the installed @electric-sql/pglite dist/index.js. The script creates an in-memory database. It does not accept a database URL.

## Decision and ranking migrations

Apply the web owner migrations in timestamp order to an isolated backend. Support submissions create linked cases and case review and resolution append an audit record in the same transaction. Badge decisions retain the private reason in the audit log and preserve the existing public note. Both case tables are inaccessible to direct member clients. The gateway reads them only after verifying the session, CEO identity and network.

Ranking review acts on a recorded gift event or tap batch. Excluding or restoring a source event changes its eligibility in the UTC calendar ranking function and records the decision. Paid and promotional funding remain separate. The admin report returns the next UTC reset from the same transaction that reads the scores. Existing backends without the calendar function continue to identify their older reports as rolling.
