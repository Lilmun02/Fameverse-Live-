# Gift send policy: staging integration handoff

Status: FIX_CANDIDATE for the isolated assertion only. No live RPC, wallet, catalog, account, or migration is changed.

Verified native baseline: `fc376ceef9669715fe5d43981ef644bec13e986e`, tree `99c24e203c96d72314942f3e0537911049123c6d`. The existing four-argument `send_fameverse_gift` verifies the room and its co-host lease. Its recipient validation and gift settlement are in the same public RPC. Its legacy three-argument sibling remains supported. The assertion does not protect either endpoint until integrated and verified.

## Wire into the existing transaction

Before effects, the existing transaction must resolve and hold consistent snapshots for these facts:

- Sender: verified `auth.uid()` or a server-verified user bound to the existing settlement identity. Never take a body-supplied actor or assume `service_role` is the end user.
- Recipient: resolve the default host or the requested recipient against room membership. Never infer eligibility from a profile, participant label, client list, or frontend role.
- Live room: authoritative room row says live with no end timestamp. Ensure room and seat state cannot change between validation and effects, using the existing transaction's lock order or an equivalent atomic guarantee.
- Viewer: backend-authorized current room viewer, including access controls already required by the app. An authenticated session alone is not positive proof.
- Seats: complete current non-host set from current same-room active co-host leases and authoritative active box seats, excluding expired/left seats. Empty means positively confirmed no active seats; null means unresolved. Keep box sending disabled until Codex/owner provide an authoritative box source and accept the host/co-host/box contract.
- Visibility: immutable authorized catalog revision, not a client flag. Deny unknown or unapproved revisions and confirm the scheduled availability at settlement. Preserve existing price authority and ledger/idempotency behavior.
- Private test: two distinct exact verified CEO identities, read through the accepted Admin Panel security contract. Room access, catalog/manifest visibility, media URL authorization and event delivery must separately be restricted to those two identities. A room flag cannot substitute for these controls. Until the isolated event/asset transport and its non-public funding behavior are verified, do not enable private test sending or send it through the public event channel.

The SQL signature is for a trusted service-side adapter. Once integrated, both deployable gift RPC variants must pass the same policy, or the unsupported legacy path must be safely retired with signed-client compatibility evidence. Do not place the check in a separate browser/API callback before the existing settlement RPC, because the room/seat facts can change between calls. Keep the existing quantity, idempotency, deductions, funded/promo shares, transaction records, and ranking side effects unchanged. No new deployment or migration is authorized by this file.

## Rehearsal

Run from the repository root with PGlite 0.6.1 installed in an isolated dependency directory:

```sh
PGLITE_MODULE=/absolute/path/to/@electric-sql/pglite/dist/index.js node --test scripts/check-gift-send-policy.mjs
```

Rehearsal uses local synthetic UUIDs only. It verifies service-only execution, positive/negative role decisions, and fail-closed test gift handling. It is not evidence of applied guards, real CEO identity, actual Stream membership, checkout, or ledger behavior.
