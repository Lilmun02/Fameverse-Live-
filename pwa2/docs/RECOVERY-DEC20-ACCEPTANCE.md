# PWA recovery: Android and iPhone acceptance

Status: FIX_CANDIDATE. No deployment, database migration, real checkout, payout,
or physical-device acceptance was performed. Do not test against a different
build and credit this exact revision. Use a pinned local/authorized QA build,
an approved non-production backend, and separate approved test identities.
Run both roles with Android Chrome and iPhone Safari; swap host and viewer.

| Area | Steps and expected result |
| --- | --- |
| Settings | Open through Profile. Wallet and Coin Shop do not appear as external shortcuts. Open the shop from Settings, then from Wallet; its single Back button returns to the correct place. Help still opens browser camera/mic permissions; no redundant Live Preferences route. |
| Policy and profile | With approved QA identities, confirm a current accepted revision does not re-prompt, then verify unsigned/restricted behavior separately. Open the actual review from Safety & Legal. Edit PFP with an approved image; reload on both phones and confirm the stored photo, account-switch isolation, and no edit control on another profile. Verify Stories and streak current/Best without counting reloads as new days. |
| Highlights | Open photo and video Highlights from a profile. Confirm the overlay covers the screen with working close, video visibly progresses (tap Play if autoplay is blocked), no clipping with device safe areas, and dismissal returns to the same profile. Check invalid media error. |
| Coin Shop | At narrow widths, check pack labels, price and Buy stay together. Compare displayed prices and IDs to the existing configured catalog. Use an approved test-only Stripe checkout and test webhook receipt only if separately authorized; verify previewing or canceling adds no coins. Do not use live payment credentials or make a real purchase for this checklist. |
| Wallet and payouts | Compare total/promotional/cash-backed coins and creator earnings with approved QA fixtures. Purchased coins show unavailable when conversion history prevents attribution. Check unauthorized payout actions are absent; verify owner eligibility/status read-only. Open and cancel the existing confirmation. Never confirm withdrawal or bank setup here; the ordinary $25 path is not the owner $1 pilot. |
| Live layout | Compare against the CEO-approved HTML with both roles. Check compact creator identity and Follow, purple heart below the name, adjacent independent FameTaps and view counts near Close, oval comments and existing F controls; keyboard must not shrink the video stage. Record any missing supporter bubbles, rose and gift affordance as failures, not acceptance. |
| Live functionality | Start only after actual confirmation. Verify both devices receive camera/audio and bidirectional comments and FameTaps, then swap roles. With host active, change the viewer network briefly and verify reconnect without duplicating messages or credit. Test exit confirmation and camera/mic cleanup. Only test gifting if the authorized QA backend provides real recipient and permission evidence; solo host must not send. |
| Acceptance record | Record exact SHA, device/OS/browser, tested session type, expected/observed, and pass/fail/not run. Redact balances and identifiers, and do not mark defects LOCKED on fixture evidence. |

## Local commands

From `pwa2/`: `npm install`, `npm test`, and `npm run build`. Then run
`NODE_PATH=/path/to/playwright/node_modules CHROMIUM_PATH=/path/to/chromium node --test test/browser/*.test.mjs`
with Playwright and Chromium installed separately and FFmpeg available. Browser
fixtures use loopback only, simulated identities and a genuinely decoded
test video. They do not verify streaming service transport or settlement.
