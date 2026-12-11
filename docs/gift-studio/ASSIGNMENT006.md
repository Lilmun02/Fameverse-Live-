# Assignment 006: Gift Studio evidence

This branch is isolated from PR #112. The browser editor/domain and private revision store are separate from public gift pricing, wallet operations, earnings, rankings, and live broadcast controls.

- The draft model implements immutable in-memory authoring operations: create, edit, duplicate disabled, reorder, metadata checks, availability, duration intent, and one audio source.
- The isolated SQL rehearsal stores revisions, confirms QA staging, prevents stale writes, and rolls back by adding a new draft revision. It does not write the public catalog. Exact operator seats have two slots and are unprovisioned; no real principal is assigned.
- Neither the browser model nor the rehearsal SQL is a deployed owner interface. They do not authorize a client-provided identity. The future trusted adapter must derive the UUID from the authenticated session, call only the private service, and validate the actual audio/video/image bytes before staging.
- The standalone trusted-worker media probe measures a quarantined local MP4/WebM, rejects multiple audio or subtitle tracks, reports BT.709 metadata and decodes VP9 alpha samples. MP4 alone does not prove transparency, absence of a baked background/underline, color accuracy, or portable playback. The probe is not yet connected to uploads and cannot prove a device will composite or play the asset correctly.
- GIF/emoji fonts, codecs and color surfaces vary. Native rendering evidence is tracked on the separate native repair branch. Exact head CI, signed Android/iPhone validation and physical host/viewer/co-host comparison are required. Automated tests are not device approval.

## Open release gates

1. Integrate Codex's owner access contract on an isolated test environment, prove both exact accounts and deny everyone else, including unrelated administrators.
2. Wire no-code authoring UI, validated private uploads and time-limited private media reads; no public URLs for private drafts/test media.
3. Verify public catalog promotion, revision pinning for accepted gift events, publish confirmation, audited rollback, and future scheduled availability without affecting in-flight events. Do not enable real coin effects from a QA revision.
4. Reconcile public and private gift permissions server-side, including active box/co-host eligibility and the old solo-host QA RPC. The new client tray rule is not a server authorization guarantee.
5. Use signed Android and iPhone candidates. Swap host/viewer roles, test active co-host and box recipients, sender receipts, combo ordering, one soundtrack, recorded duration, original color, no underline or unwanted background. Verify both authorized accounts and a denied control account. No LOCKED status before the owner accepts.
