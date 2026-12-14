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

This package has no production webhook or migration. The exact likes and
separate signing-clock rules, Story media persistence, live reconciliation,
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
