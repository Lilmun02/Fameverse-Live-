# First Verse #187: staged evidence receipts

On top of the existing First Verse V2 candidate, this isolated adjunct writes
one verified continuous interval atomically with its provider and engagement
receipts. Authenticated clients get no writer grants. A trusted backend must
verify and match provider facts before calling the function. Replays may not
add duration or reuse an engagement receipt. This does not award a badge or
change any existing requirement or award.

Before hosted use, wire the approved provider reconciler: independently
authenticate the raw webhook, persist verified boundaries, and join on actual
provider participant connection, internal live room and app-owned role. A
join/leave span alone is not proof: exclude backstage time, and do not assume
an HLS viewer appears as an RTC participant. Reconnects must not turn a gap
into watch or host time. Match accepted other-user comments and eligible
likes to the same continuous interval from the app's trusted records. Never
pass unverified client IDs, durations or counts as evidence.

Reference: https://getstream.io/video/docs/api/webhooks/events/

This package has no production webhook or migration. The separate signing-clock rules, Story media persistence, live reconciliation,
and native HTML/device parity remain separate acceptance gates. No new
payout behavior is included.

## Verified Stream adapter

`scripts/lib/first-verse-stream.mjs` authenticates participant boundaries using
Stream's [raw-byte webhook contract](https://getstream.io/docs/platform/webhooks/)
and matches the exact participant connection using the [Video event schema](https://getstream.io/video/docs/api/webhooks/events/).
It clips the candidate interval to the trusted broadcast/role window and caps
it using Stream's reported duration. HLS is intentionally not inferred from an
RTC event. The isolated database fixture passes a signed synthetic interval to
the existing receipt writer twice and verifies it persists once.

This is not an active endpoint, event repository, or complete reconciler.
Before use with a real room, the ingest service must persist authenticated
events with idempotent processing, verify the association against authoritative
Fameverse broadcast/role records, then persist accepted same-room engagement
and run all mission gates. Do not feed account roles or watch claims from
a phone or browser into the adapter. No badge rules changed.

## Private Story retention proof

The original Story table records publication and expiry, not whether the actual
file was present. The new isolated receipt writer requires the existing Story
owner, live availability after twelve hours, and unchanged Storage metadata for
the exact object/version. The trusted worker must read the actual object through
the [Storage API](https://supabase.com/docs/guides/storage/schema/design), verify
that the current version is the one downloaded, and calculate byte count and
SHA-256 before it submits the receipt. Metadata is only read. Re-uploaded,
expired, deleted or mismatched objects do not earn a receipt. A proof observed
before cleanup is retained. The staged status function requires this receipt for Story completion. The
worker is not active or configured. Stage a real Storage object before approving
the evidence flow.

## First Verse Android/iPhone acceptance (not run)

Use separate QA accounts and rooms on both platforms; record the build SHA,
backend candidate, account role and resulting displayed progress.

- Host 9m59s with a real other-user comment: no credit. Host 10m with a
  qualifying comment: credit once. Self-comments and duplicate events do not qualify.
- Watch 4m59s: no credit. At 5m, test zero and ten eligible likes according to
  the owner-confirmed rule: five minutes alone qualifies; likes are optional.
  Repeat after reconnect; verify the signed duration,
  not a local timer, and test the actual viewing transport.
- Post real Story media, remove one before twelve hours and let another persist.
  Missing or replaced media must not count. Confirm the qualifying Story once.
- Co-host 9m59s versus 10m; separately host 29m59s versus 30m. Verify that an
  inactive seat, backstage time, and connection gaps do not add credit.
- Open on five distinct UTC days; same-day resumes on both devices stay a single
  day. Verify the progress belongs to the right account after sign-out/switch.
- Try incomplete, fully verified and previously earned accounts. Check that only
  verified qualifying progress can add a badge, and that existing awards persist.

Owner confirmed that five verified watch minutes qualify without likes. Likes
may still be recorded where verified. The V2 wire key remains unchanged.

## Dec 22 isolated candidate

The server-only Story byte collector is in `scripts/lib/first-verse-story-proof.mjs`.
It bounds the download, hashes actual bytes, checks the active object/version
before and after reading, and submits a proof only to a trusted record callback.
The SQL receipt writer revalidates the object's version and ownership
transactionally. No browser claims, live credentials or deployments were used.
Hosted scheduling, trusted reader/writer adapters and an approved isolated
Supabase environment remain required. Do not enable this for public accounts yet.
