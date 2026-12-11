# Assignment 007: Gift Studio integration candidate

No deploy, production migration, new admin panel, or ledger changes. The only
Admin Panel change mounts the editor in Gifts & Coins when the existing
authorized section response explicitly advertises `giftStudioCapability:
'private-qa-v1'`. The exact PR #112 baseline is `3a54cc8833c08dfdbd9ee2698ddeb6fc8020fbc6`; it is
not edited in place. The browser intentionally uses the existing same-origin
session cookie. It does not create a login, add privileged client credentials,
trust a role flag, or fall back to a browser-only catalog.

## What is runnable now

- Existing Admin Panel fixture + real Studio handler and protected PostgreSQL
  records + quarantined media on isolated disk. The QA test supplies synthetic
  verified principals through dependency injection; no real CEO profile is seeded.
- Draft creation/edit/duplication, numeric display order, archive/restore, price,
  categories, UTC schedule, enable/disable, revision conflict/history/recovery,
  and explicit QA publication. Draft changes never change active QA availability
  until confirmed publication, including disabled and archived versions.
- Uploaded MP4/WebM, PNG/JPEG/WebP and separate audio are privately byte-probed.
  Private browser preview uses revocable blob URLs, never an unrestricted media URL.
- QA publication verifies natural or trimmed H.264/yuv420p/BT.709 MP4 up to 30 s.
  When trimming or using a separate soundtrack it produces one normalized MP4
  with at most one AAC track. Draft history retains original sources; the staged
  snapshot stores immutable normalized playback separately.
- Opaque MP4 cannot be made transparent by the player. Existing legacy playback
  remains, and opaque media cannot be described as a transparent live overlay.

## Integration gates

1. Codex's reviewed hosted verifier must provide a current authenticated
   identity with the intended origin/IP/session checks to the transport on
   **every** operation. Provision exactly the two approved account UUIDs through
   protected configuration. The existing response must advertise the capability
   only for those sessions after staging infrastructure is ready.
2. Use separate private staging object storage, bounded and sandboxed processing
   jobs (the local disk and subprocess worker are rehearsal only), rate/size
   limits, durable job receipts, and revocable authenticated byte delivery.
3. Wire both legacy send entry points to [the permission handoff](./gift-send-policy-integration.md)
   inside the existing settlement transaction, from server-owned session, room,
   recipient membership and seats. Do not trust client role, coin price, or gift
   flags. Real box eligibility and two-account-only transport remain gates.
4. Introduce an approved, transactional public catalog and one authoritative
   revision binding from server price/receipt through signed clients. Publishing
   publicly without rebuilding the app needs a signed build that already consumes
   the trusted catalog; current legacy builds do not. The isolated native
   validator does not switch the installed tray to a new catalog.
5. Do not activate without the physical checklist below and explicit owner
   approval. No production migration is included in this assignment.

## Physical Android / iPhone acceptance (not run)

Capture exact git/build/patch IDs, OS/device models, account roles, catalog
revision, time, and an unobstructed side-by-side recording with sound.
Use isolated QA and synthetic balances; no live financial settlement.

| Check | Pass condition |
| --- | --- |
| Android sends, iPhone receives; then swap devices | Match sender, amount, color, audio cue, and measured start/end on both devices. Compare with the approved master. |
| Solo host, viewer, active co-host, active box member | Solo host can browse but cannot send; eligible viewers and active participants can send to another eligible person. Expired seats, self-gifts, and ended rooms are denied by the server. |
| Replay/rapid gifts and reconnect | One render/audio per accepted event, FIFO order and no stale playback, duplicate charge, or double sound. |
| Crop, transparency and layout | No underline, no unintended background, no chat/host-controls obstruction. Verify each gift on both devices and rotate only if the supported live mode allows it. |
| Draft, private QA, and released visibility | Confirm pre-window, active and end boundaries in UTC; ordinary and non-CEO admin sessions cannot discover, send, receive, or fetch private gifts; an approved public revision appears only to eligible viewers. |
| Revision consistency | Publish consecutive revisions while a gift is in flight. Earlier receipts retain original sender/price/media/duration; later receipts use authorized active revision. |
| Failed media / offline / app lifecycle | Failed or stale media produces no replacement backdrop, duplicate audio, stuck queue or unauthorized fetch after locking. |
| Coin and analytics regression | Compare exact ledger, split, transaction, and ranking effects with the existing approved baseline; reconnection and retry must not charge twice. |
| Studio operation | Both CEO accounts complete edit, upload, preview, schedule, archive/restore, recovery, and explicit staged publication; signed-out and revoked sessions are blocked immediately. |

Do not classify LOCKED until physical and secured staging evidence is attached.
