# Fameverse PWA 2.0

Isolated development root. Do not change the existing website, native application, root deployment configuration or production backend as part of this revamp without explicit authorization. Build 48 remains independently tracked.

## Approved product scope

React PWA with Stream Video SDK, shared Supabase authentication and existing wallet/earnings ledger, creator payouts, 70% creator / 30% platform share and $25 minimum withdrawal. Existing website must not gain livestreaming. Separate deployment and hostname require owner approval.

## Payout integration gate

Reuse verified existing server-side payout contracts; do not create a second wallet or trust client-calculated balances. Stripe is the approved provider for web coin purchases and creator payouts. Do not include alternate payout providers or native in-app purchase flows. Provider contracts and sandbox acceptance must be verified before exposing payments. Audit creator request RPC, ledger reservation, ownership, policy eligibility, idempotency, refund holds and terminal reconciliation before enabling requests. Keep payout execution disabled until sandbox and owner acceptance. Do not modify production payment contracts or historical ledger entries without approval. Verify the server-side 70/30 calculation and rounding basis before enabling gifts; never apply a second split to already credited earnings.

## Continuous hardening

For each repair: reproduce, identify root cause, fix, add regression test, challenge the test with controlled negative cases, verify CI, then obtain physical Android/iPhone and owner acceptance before LOCKED. Separate Codemagic workflow and Vercel deployment are proposed; no automatic production publishing. Require website isolation, payment invariants and browser/device acceptance.

Status: OPEN — private development, not release-ready. Match native UI and behavior; hide unfinished features from release. No public deployment until the complete required experience is verified.

## Stream credential bridge — FIX_CANDIDATE

The PWA bridge now uses Vercel's documented Web `fetch` export instead of a bare Node handler. Isolated unit and loopback HTTP tests cover the exported entry, caller/room delegation, denials and non-cacheable responses with a mocked upstream; they do not establish that real Stream credentials work.

Pending: confirm the PWA is the Vercel project root and `/api/stream-token` is deployed, obtain authorized access through the development-domain SSO gate, verify existing Supabase/Stream configuration without exposing secrets, and test actual host/video/audio and viewer playback on iOS and Android. Production readiness and Owner acceptance remain outstanding. Roll back this change by reverting its commit on the development branch if needed.
