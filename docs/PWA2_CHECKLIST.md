# Fameverse PWA 2.0 — Engineering Checklist

Status: `done` (automated evidence recorded), `open`, `blocked` (needs owner/physical).
Automated-only items are never LOCKED. Physical acceptance is owner-only on real phones.

## M0 Baseline preservation
- [done] Recover production source of `dpl_HyMKdVsYNiqrVCJ1ggdzMeb4tJZb` → `385cf79`
- [done] Preserve abandoned Stream candidate as bundle backup
- [done] Live follower-list RLS (20261204094834) recorded in supabase/migrations/20261204_private_follow_lists.sql (already applied; not re-run)

## M1 Foundation and parity
- [done] Install: PNG 180/192/512 rasterized from the original `icon.svg` crown; manifest + apple-touch-icon
- [done] Service worker reviewed: no fetch handler, caches nothing (no private data cached); updates only before mount. `sw.js` is shell-locked; activation navigates open windows, so any future `sw.js` edit must be scheduled outside live broadcasts
- [blocked] `scripts/check-one-pwa-shell.mjs` already fails at baseline `79cd92a` (not in `verify`); reconcile with owner before relying on it
- [n/a] Offline fallback: no fetch handler by shell law; adding one needs owner approval

## M2 Core functionality
- [done] Profile privacy: visitor counts only, "This list is private."
- [done] Follow Back / Following on profiles, Friends on own list rows
- [done] Password reset: Forgot password (60 s cooldown, rate-limit aware), recovery-session-bound new password + confirm (ported from `review/cto-password-reset-recovery-guard-oct31`)
- [blocked] Owner: confirm Supabase Auth redirect allow-list includes the PWA origin; one real reset email on a phone
- [blocked] Co-host: two-phone physical acceptance before enabling in production

## M3 Governance
- [done] Settings → Gift badges (nine tiers), profile shows earned badge + level only
- [done] Settings: Account details sends a real password reset email; placeholder security row removed; Privacy states follower-list privacy
- [done] Settings: Notifications shows real published in-app notices (SystemNotices); no decorative switches
- [blocked] Settings: Live preferences + device push — native reference (build47 settings) is also "Coming soon"; no owner spec for which controls exist. Owner spec required
- [blocked] Policy replacement wording: draft `90c76ed` is not effective; needs owner-approved text
- [blocked] First Verse mission list: needs owner-confirmed requirements; no awards issued

## M4 Economy
- [blocked] Any payment infrastructure change requires separate authorization
- [done] Read-only wallet / transaction history wiring audit (docs/PWA2_WALLET_AUDIT.md); history screen awaits owner spec

## M5 Reliability
- [done] Bundle size: vendor chunk split (main 570 kB -> 171 kB + 398 kB vendor); immutable cache header for /assets

## M6 Regression verification
- [done] `npm run verify` + 18 Playwright mobile tests at each checkpoint

## M7 Physical acceptance
- [blocked] Android Chrome + iPhone Safari installed PWA (owner)

## M8 Release readiness
- [done] Production deployment: dpl_7hBTf1kfxBU6Zb9K4UjKdgFSAiqt (owner-approved); physical phone acceptance still pending
