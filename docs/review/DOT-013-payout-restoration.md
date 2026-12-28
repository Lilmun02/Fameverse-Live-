# DOT-013 — Settings and original payout restoration (CTO review)

Authorization: CEO Assignment 013. Surface: PWA2 (`pwa2/`), exact starting
commit `c2234263b5ee75f95a8fa7dde97a247981838543`. Gift, camera, profile,
Follow, native, wallet accounting, payment provider and database are protected.
No production publication, database mutation, payout or Stripe request performed.

## Source recovery and cancellation

The $1 treasury-test UI was introduced in `ccbc828a4068e353551d4a7602d845f6810036db`.
The pre-test `pwa2/src/us-withdrawal.jsx` from its parent is byte-identical to
the current ordinary screen (SHA-256
`76b5ee80d1c6624e4396c4283acbe44a817434327c25b436537588ac71a1a128`).
The isolated repair removes only the temporary owner test component and its
references; the ordinary $25 screen, bank verification, explicit confirmation,
eligibility, settled funds and existing history remain unchanged. Settings
does not call payout eligibility until Withdrawals is opened. The PWA proxy
rejects canceled treasury-test actions before upstream execution; it retains
the original status/onboard/withdraw/reconcile contract. No production route or
service was changed.

## Mandatory executive gate: actual hosted service

Read-only inspection of deployed Supabase Edge Function `stripe-us-payout`
on 2026-12-28 UTC confirms version 7 (JWT required), source bundle SHA-256
`ec462f68a20505c55189a2be306e596b568ba8497eb4de39efb0a9b678aea944`.
Its entrypoint line 12 **hardcodes** `FV_OWNER_TEST_ENABLED:'true'`; an
environment-secret change alone cannot disable this override. Line 22 admits
`status`, `onboard` and the three temporary `owner_test_*` actions, but
rejects ordinary `withdraw` and `reconcile`. Therefore the restored original
PWA screen is not evidence that a real ordinary payout can be submitted.
The PWA proxy cannot disable direct access to the existing Edge Function.

### Proposed restricted change — approval required, not executed

1. CTO pin and reverify exact live v7 source bundle and existing reservation
   history; preserve treasury records and legitimate balances. Do not cancel,
   rewrite, settle or delete any existing reservation or receipt.
2. In the existing Edge wrapper, change the explicit
   `FV_OWNER_TEST_ENABLED:'true'` override to `'false'` and allow only
   `status` and `onboard` until the separate ordinary-withdrawal gate is
   approved. Keep JWT, origin rules, credentials, provider and ledger intact.
   This retires the canceled test even if someone calls the Edge URL directly.
3. For ordinary restoration only after CTO validation and separate CEO
   approval, review allowing `withdraw` and `reconcile` in the same wrapper.
   The existing endpoint enforces authenticated pilot eligibility, $25 amount,
   verified US bank, settled funds, reservation/claim and verified settlement.
   Do not widen eligibility, change thresholds, create new reserves, replace
   the provider, or alter creator funds. Do not replay the $1 test.
4. Exercise only isolated fixture/contract tests and read-only verification
   before any proposed hosted rollout. Apply a separately authorized service
   change only once the CEO approves the exact diff and rollback path.
   No deployment or financial operation is authorized by this document.

## Browser acceptance checklist (no money movement)

Open Profile → Settings repeatedly on iPhone and Android: coin and earnings
reads settle independently, existing refresh works after network restoration,
search routes to the same eight approved entries, Account & security sign-out
cancellation, Privacy permissions refresh, Notifications saved choice, Safety
& legal existing documents/decision and one Back control, Help links, Wallet
and Coin Shop return to their actual origin. Verify real balances and history
read-only; do not buy, withdraw, or change bank setup during acceptance.
Confirm no $1 owner-test controls or requests. The ordinary payout page keeps
the approved $25 threshold and bank/settled-fund gates; use cancel only.
Physical testing and hosted ordinary withdrawal capability remain open.

Rollback candidate: return to exact starting commit on a separate approved
preview; never restore treasury-test controls to production without CEO
approval. No defect classified LOCKED.

## Separate Settings backend gate — Notifications

Read-only catalog checks on 2026-12-28 UTC confirmed `beta_coin_wallets`
exists and authenticated users have execute on the earnings summary RPC.
However, the existing `system_alert_preferences` table referenced by
`pwa2/src/alert-preferences.mjs` does **not** exist in the hosted database.
No notification/alert/preference tables or matching preference columns were
found in the public schema. The verified account-scoped opt-in/out contract
passes isolated browser and unit tests, but the actual hosted preference
remains unavailable (not an opt-out, and not a device-push mechanism).
The client now fails visibly and allows a retry; it never pretends to save.

CTO review: recover or approve a durable store matching the existing two-field
contract (user_id, opted_in) with unique account identity, authenticated
self-only SELECT/INSERT/UPDATE and fail-closed RLS. Explicit CEO database
authorization and isolated migration/rollback verification are required
before application. Do not infer consent, backfill opt-ins, substitute local
storage, or modify mandatory policy notification delivery. No schema changes
were made.
