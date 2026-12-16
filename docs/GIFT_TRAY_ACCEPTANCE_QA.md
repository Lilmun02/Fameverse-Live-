# Gift tray acceptance, not release authorization

`node --test tests/gift-qa/tray-contract.test.mjs` checks a fixture-only
contract. It changes no gift IDs, prices, labels, artwork, featured behavior,
send eligibility, receipts, or accounting. Passing fixtures cannot approve a
catalog, a build, or a device.

Capture the actual public viewer tray, excluding drafts, archived items and
private QA entries. Provide the validator with version 1, observed visible viewer
balance count, and the union of gifts across tabs: ID, integer coin price,
displayed tier, and artwork mode with a reference to the displayed asset. Count
balance affordances as rendered, not by tallying Wallet accounts. Do not pass
configured desired values as observations, or label a keyboard glyph as a
neutral vector. No tester names, wallet amounts or credentials are needed.

| Tier | Coins |
| --- | --- |
| Bronze | 1–99 |
| Silver | 100–999 |
| Gold | 1,000–9,999 |
| Platinum | 10,000+ |

Use only one 1-coin public gift in Bronze. Verify it has recognizable custom
art and lightweight playback. Neutral artwork is a fallback for a missing
non-entry asset, not approval to ship Yacht without its own art. Obtain owner
selection of the real entry gift and approval of any real catalog changes;
fixtures do not choose the gift or make price changes.

## Android and iPhone (not run)

Use the same pinned catalog, approved QA build and isolated room on both devices.

- Open the tray using the existing gesture/button. Check the bottom sheet,
  left-side Recharge, four tiers and one visible viewer coin balance.
- Compare actual tray entries to the captured snapshot, particularly prices 99,
  100, 999, 1,000, 9,999 and 10,000. Verify actual Yacht art, not a keyboard boat.
- Solo host: browse only. Eligible viewer, co-host and box participant: verify
  allowed recipient choices using synthetic funds and receipts. Private gifts:
  both verified CEO test seats allowed; unrelated users denied.
- Compare the same approved gift on both phones in viewer, host and co-host
  roles: art/color, sender label, timing, no underline/background overlay,
  sequential deduplicated playback and synchronized single-track audio.
- Record build SHA, catalog version, role, device/OS and outcome. No eligible
  gift or amount may be assumed from a screenshot. Keep any missing proof OPEN;
  local fixtures and CI do not substitute for physical owner acceptance.
