# PWA 2.0 Completion Register (Master Directive 002)

Branch `pwa2/perplexity-dev-dec04`. Read this first when resuming. Status per directive section.
Legend: DONE = implemented + automated evidence (still FIX_CANDIDATE until phone acceptance);
PRESERVED = existing baseline behaviour kept and tested; BLOCKED = needs owner input/approval; OPEN = not started.
No row is LOCKED: physical Android/iPhone acceptance has not been performed.

| § | Area | Status | Evidence / blocker |
|---|---|---|---|
| 05 | Live streaming (Sable layout, co-host, chat, End Live) | PRESERVED | Baseline 385cf79 (= prod dpl_HyMK source); law checks in `verify`; co-host disabled in prod. BLOCKED: two-phone co-host acceptance |
| 06 | Gift system | PRESERVED | gift-backend / tray / resilience law checks pass; assets untouched |
| 07 | Rankings (Fameboard daily/weekly UTC) | PRESERVED | e2e: windows, categories, retry, UTC rollover. Tabs are Supporters/Pulse/Creators; directive lists Creators/Pulse/Taps — owner to confirm naming |
| 08 | Policy system | PARTIAL | Review + explicit decision + server verification (e2e). BLOCKED: approved replacement wording (draft 90c76ed not effective) |
| 09 | First Verse | BLOCKED | Inbox shows server-confirmed unlock only. Mission list/requirements need owner confirmation |
| 10 | Appreciation badge | BLOCKED | Inbox reads `profile_recognition_awards` (0 rows). Award mechanism/design need owner authorization |
| 11 | Inbox & notifications | DONE | 70ddc46: private system Inbox (updates, First Verse, badges, policy) + read/unread; e2e `inbox-settings.spec.js`. BLOCKED: closed-app push + account-synced opt-in need DB tables (migration approval) |
| 12 | Settings (Account & Security, Safety & Legal, Notifications, Live Preferences) | DONE | 9245d9e password reset/privacy; 70ddc46 Notifications + Live preferences (creator_live_drafts) |
| 13 | Auth & security | PARTIAL | Password reset f83ac4b; RLS follower lists 20261204094834; wallet RLS audit. BLOCKED: Supabase redirect allow-list must include PWA origin; session-expiry test on phones |
| 14 | Payments & economy | BLOCKED | Read-only audit `docs/PWA2_WALLET_AUDIT.md`. `stripe-return` redirects to fameverse.app/coins, not the PWA; changing it is a payment-infrastructure change needing separate authorization. No real transactions performed |
| 15 | Owner control center | PRESERVED | Not exposed in PWA; PR #112 untouched |
| 16 | PWA foundation | DONE (automated) | Manifest + PNG icons d56b9c2; sw.js unchanged (shell-locked). BLOCKED: Android/iPhone install acceptance |
| 17 | Update experience | PRESERVED | `src/services/app/pwaUpdate.js` + app_release_state; immutable hashed assets c8a9389 |
| 18 | Performance | PARTIAL | Vendor split 570→171 kB main c8a9389; no device CPU/thermal measurements possible here |
| 19 | Bug Spray | ongoing | FIX_CANDIDATE: stale Live-draft autosave echo (70ddc46, regression test) |

## Deployments
- Production fameverse-pwa: see `docs/PWA2_HANDOFF.md` deployment rows. Rollback: dpl_HyMKdVsYNiqrVCJ1ggdzMeb4tJZb.

## Resume checkpoint
Next unfinished requirement: owner inputs listed as BLOCKED above, then phone acceptance (§22 check 3).
