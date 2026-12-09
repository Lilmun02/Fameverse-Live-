# Accounts v2 recipient-only candidate — NOT APPROVED FOR LIVE

Stripe rejected the existing legacy account creation request, requiring Accounts v2 and losses_collector=stripe. Stripe's current marketplace create guide explicitly requires both collectors=application for a recipient-only account requesting stripe_balance.stripe_transfers. These cannot both be satisfied in that configuration. Do not add merchant capabilities, accept platform loss liability, or switch charge flow as a workaround without Stripe confirmation and owner approval. This isolated module does not change live account creation, transfer handling, checkout, or permissions. Tests use fictional account/email data only.

References:
- https://docs.stripe.com/connect/marketplace/tasks/create
- https://docs.stripe.com/connect/risk-management/connected-accounts-with-managed-risk
- https://docs.stripe.com/connect/hosted-onboarding?accounts-namespace=v2
