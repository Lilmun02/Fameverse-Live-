# USA live payout — isolated contract candidate

No Stripe API calls, transfers, onboarding account creation, deployment or database changes occur from this module. Tests are local assertions, not Stripe sandbox transactions.

Reuse existing creator ledger, $25 minimum, real available earnings excluding QA sources, existing reservation lock, approved payout request and one debit per request. Never cash out purchased coin balance. Do not change coin checkout or existing provider records.

Before enabling: Stripe Connect approval for the business model, authenticated hosted US onboarding, server-only connected account mapping (never accept destination IDs supplied by clients), separate Stripe provider request RPC with the same ledger reservation lock, durable atomic processing claim and one transfer/payout ID per request, authenticated owner-only pilot restriction, connected payout schedule control, live-key and account verification, verified webhook or authenticated provider retrieval, event deduplication and a protected final ledger debit. Existing generic review RPC must not allow Stripe payouts to be marked paid manually. A transfer is not a bank payout. Keep reservations on ambiguous submissions and failed bank payouts until reconciled; do not automatically retry expired idempotency keys. Never release or debit a reservation twice. No legacy PayPal or QA request may be routed to Stripe.

Pilot: owner completes live Stripe onboarding, verifies eligible cleared earnings and sufficient settled USD platform balance, reviews amount and destination, and personally submits the first $25 request. No real transfer is authorized by preparing this candidate.
