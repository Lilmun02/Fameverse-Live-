# Fameverse PWA 2.0 — Engineering Checklist

Status: `done` (automated evidence recorded), `open`, `blocked` (needs owner/physical).
Automated-only items are never LOCKED. Physical acceptance is owner-only on real phones.

## M0 Baseline preservation
- [done] Recover production source of `dpl_HyMKdVsYNiqrVCJ1ggdzMeb4tJZb` → `385cf79`
- [done] Preserve abandoned Stream candidate as bundle backup

## M1 Foundation and parity
- [open] Install: raster icons (180/192/512) in manifest; iOS apple-touch-icon
- [open] Service worker: no forced skipWaiting during live; private data never cached
- [open] Offline fallback page without private data

## M2 Core functionality
- [done] Profile privacy: visitor counts only, "This list is private."
- [done] Follow Back / Following on profiles, Friends on own list rows
- [done] Password reset: Forgot password (60 s cooldown, rate-limit aware), recovery-session-bound new password + confirm (ported from `review/cto-password-reset-recovery-guard-oct31`)
- [blocked] Owner: confirm Supabase Auth redirect allow-list includes the PWA origin; one real reset email on a phone
- [blocked] Co-host: two-phone physical acceptance before enabling in production

## M3 Governance
- [done] Settings → Gift badges (nine tiers), profile shows earned badge + level only
- [open] Settings sections functional, no placeholder copy presented as features
- [blocked] Policy replacement wording: draft `90c76ed` is not effective; needs owner-approved text
- [blocked] First Verse mission list: needs owner-confirmed requirements; no awards issued

## M4 Economy
- [blocked] Any payment infrastructure change requires separate authorization
- [open] Read-only wallet / transaction history wiring audit

## M5 Reliability
- [open] Bundle size (~650 kB main chunk): code-split non-live screens

## M6 Regression verification
- [done] `npm run verify` + 17 Playwright mobile tests at each checkpoint

## M7 Physical acceptance
- [blocked] Android Chrome + iPhone Safari installed PWA (owner)

## M8 Release readiness
- [blocked] Production deployment awaits owner approval
