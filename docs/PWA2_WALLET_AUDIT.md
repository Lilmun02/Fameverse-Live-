# PWA 2.0 Wallet / Transaction History Audit (read-only)

Date: 2026-12-04. Supabase project `lwasmvzsagowgmiqssph`. No schema, data or payment changes were made.

## Client wiring (`src/services/giftWallet.js`, `src/hooks/useGiftWallet.js`)
- Balance: `select balance from beta_coin_wallets where user_id = <self>` (read-only).
- Refill: `rpc('refill_beta_wallet')` (beta coins only, server-authoritative).
- No client code reads `beta_coin_ledger`, `gift_events` or `fame_coin_store_transactions`; there is no transaction-history screen in the PWA.

## Database access for role `authenticated`
| Table | Grant | RLS read rule |
|---|---|---|
| beta_coin_wallets | SELECT only | own row |
| beta_coin_ledger (delta, balance_after, event_type, gift_event_id, created_at) | SELECT only | own rows |
| gift_events | SELECT only | sender or recipient |
| fame_coin_store_transactions | SELECT only | own rows |
| creator_earnings_ledger / creator_gift_share_accruals | SELECT | own creator rows or owner role |
| cash_reward_reserve_ledger | SELECT | owner role only |

## Findings
- No client write path to any balance or ledger table exists; all mutations go through security-definer RPCs.
- A read-only history view could be built from `beta_coin_ledger` with no backend change.
- Not implemented: a history screen has no owner-approved spec (layout, copy, which event types to show). Owner decision required.
