# Fameverse PWA 2.0 — Engineering Handoff

Read this before starting any new session. Update it after every milestone.

## Canonical line

- Branch: `pwa2/perplexity-dev-dec04` (owner-authorized Perplexity checkpoint branch, Dec 4 2026).
  Push every checkpoint here and confirm the remote SHA. Never merge to `main`,
  native or recovery branches without owner approval.
- Baseline: the restored original PWA with native parity — `native/full-parity-v1`
  `79cd92a` plus the exact source of production deployment
  `dpl_HyMKdVsYNiqrVCJ1ggdzMeb4tJZb` (project `fameverse-pwa`, team `aiw-core`,
  https://fameverse-pwa.vercel.app). Recovered via the Vercel deployment files API;
  rebuilt asset hashes matched production (`index-DLLqldFb.js`, `index-Nyr6uXoj.css`).
  Recovery commit: `385cf79`.
- NOT the baseline: the Stream app under `pwa2/` on `pwa2/production-development-dec02`
  (`7065f0c`). Owner abandoned it. Its candidate commits (`f5739c6` … `37061d7`, branch
  `pwa2/foreground-efficiency-dec04`) are preserved only as a backup bundle
  (`docs/backups/stream-pwa2-candidate-37061d7.bundle`, requires `7065f0c`).
  Ideas there (password-recovery event flow, raster install icons, private offline
  fallback) may be ported deliberately, never wholesale.

## Environment

- Node 20 works with `npx -y npm@11.6.0 install` (bundled npm 10 crashes on `edgesOut`).
- `npx -y npm@11.6.0 run verify` = lint, typecheck, unit, all law checks, build.
- `npx playwright install chromium` then `npx playwright test` (mobile Chromium, fixture network only).
- `.gitignore` does not exist; keep `node_modules/`, `dist/`, `test-results/` out of commits.

## Backend state (Supabase `lwasmvzsagowgmiqssph`)

- Live: daily open streak migration (version `20261204084957`, file
  `supabase/migrations/20261204_daily_open_streaks.sql`); follower privacy RLS
  (version `20261204094834`, applied to all accounts by owner approval — users read only
  their own follow edges; counts via `get_profile_social_counts`). The RLS SQL file is
  not in the repo yet; recover it from the database migration history before any rehearsal.
- No other database changes are authorized.

## Production state

- Production = `dpl_HyMKdVsYNiqrVCJ1ggdzMeb4tJZb` = commit `385cf79` source. Co-host disabled
  in production by owner-approved release rule (`src/config/cohostRelease.js`); requires
  two-phone physical acceptance before enabling.
- Nothing after `385cf79` is deployed. Production deploys need explicit owner approval.

## Owner decisions (Dec 4 2026) — encoded in law checks

- Profiles show only the earned gifter badge and level beside the name. No badge or
  level without gifting coins. Owner/admin profiles hide the gifter badge (unchanged).
- Full badge collection, gift totals and next unlock live in Settings → Gift badges.
- Follower and Following lists are private for every account. Visitors see real counts;
  tapping says "This list is private." and no names are fetched.
- A profile's follow button shows Following / Follow Back / Follow. "Friends" appears
  only on rows in your own lists (mutual follow).

## Milestone log

| Milestone | Commit | Evidence |
|---|---|---|
| M0 baseline recovered | `385cf79` | build hash = production; 21 unit pass |
| Profile privacy + Settings gift badges | `ed68e5c` | verify pass; 14/14 Playwright mobile |
| Password reset | `f83ac4b` | verify pass; 17/17 Playwright mobile |
| Install icons | `d56b9c2` | verify pass (24 unit); 17/17 Playwright mobile |
| Settings account/privacy | `9245d9e` | verify pass; 18/18 Playwright mobile |
| M5 vendor split + asset caching | `c8a9389` | verify pass (24 unit); 18/18 Playwright mobile |
| Follower RLS SQL recorded + wallet audit | `0900934` | docs/SQL only; verify pass |
| System Inbox + Notifications + Live preferences | `70ddc46` | verify pass (29 unit); 24/24 Playwright mobile; not deployed |
| Production deploy 2 (standing owner approval for gated repairs) | `f7a8a14` | dpl_BuvJjWYrbfskgBtoUFiA1Bmh7YQC; served hashes = local build; 29 unit + 24/24 Playwright mobile. Rollback: dpl_7hBTf1kfxBU6Zb9K4UjKdgFSAiqt |
| Production deploy (owner-approved 2026-12-04 11:52 EST) | `9b7df35` | dpl_7hBTf1kfxBU6Zb9K4UjKdgFSAiqt on fameverse-pwa.vercel.app; served hashes = local build; verify pass; 18/18 Playwright mobile. Rollback: dpl_HyMKdVsYNiqrVCJ1ggdzMeb4tJZb |

## Next executable tasks

See `docs/PWA2_CHECKLIST.md`.

## Dec 04 owner-defect pass (15f60d6)
- Production dpl_8xUfFgGshFRnSLFEP94szgyHj8Vn, aliased fameverse-pwa.vercel.app; served assets index-DwO-REqn.js / vendor-BZ0VQB_x.js / index-B6S1uSEz.css match the tested build.
- verify passed (35 unit, all laws); Playwright 28/28.
- Not physically verified: iPhone safe-area band, gift video stall recovery.
