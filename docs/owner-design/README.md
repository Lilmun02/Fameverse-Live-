# Owner design source preservation

- Dev Studio export: design-v1.json, Approved, saved 2026-12-06T04:27:41.477Z.
- Live layout: Fameverse-Live-Layout-Studio.html, later saved editor snapshot from 2026-12-04T18:26:57Z. The HTML broadcast arrangement takes precedence over simulated broadcast placeholders in Design V1. Verify against owner before device acceptance; no assumption of edits made after this saved snapshot.
- Neither source is production logic. Never import sample names, counts, fake comments, simulator data, policy text, or editor controls into the native app.
- Profile and Settings retain native parity; Inbox unchanged. Home export has no items and its nav array contains only Home and Profile. Do not delete functional Discover or Live routes from the production shell based on that incomplete export.
- This commit applies the explicitly exported Home background to the existing live-feed browse states and retains the saved geometry as a reference for later shared host/viewer implementation. No claim of full live or app-shell parity.
