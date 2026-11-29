# Fameverse PWA 2.0

Isolated development root. Do not change the existing website, native application, root deployment configuration or production backend as part of this revamp without explicit authorization. Build 48 remains independently tracked.

## Approved product scope

React PWA with Stream Video SDK, shared Supabase authentication and existing wallet/earnings ledger, creator payouts, 70% creator / 30% platform share and $25 minimum withdrawal. Existing website must not gain livestreaming. Separate deployment and hostname require owner approval.

## Payout integration gate

Reuse verified existing server-side payout contracts; do not create a second wallet or trust client-calculated balances. Existing repository contains PayPal payout processing and synchronization functions; Manus handoff and actual sandbox acceptance remain unverified. Audit creator request RPC, ledger reservation, ownership, policy eligibility, idempotency, refund holds and terminal reconciliation before enabling requests. Keep payout execution disabled until sandbox and owner acceptance. Do not change existing payout provider or historical ledger entries. Verify the server-side 70/30 calculation and rounding basis before enabling gifts; never apply a second split to already credited earnings.

## Continuous hardening

For each repair: reproduce, identify root cause, fix, add regression test, challenge the test with controlled negative cases, verify CI, then obtain physical Android/iPhone and owner acceptance before LOCKED. Separate Codemagic workflow and Vercel deployment are proposed; no automatic production publishing. Require website isolation, payment invariants and browser/device acceptance.

Status: OPEN. This document establishes scope only; no runtime implementation or payout readiness is claimed.
