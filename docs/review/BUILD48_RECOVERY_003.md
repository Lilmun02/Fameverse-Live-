# Build 48 recovery, Assignment 003

**FIX_CANDIDATE. Not for deployment.** The prior reviewed native tree is
`aff687a85be381fc708c5d2ee41f0807ed22a2e2`. No real award, push send,
production migration, release, or merge is part of this candidate.

## Recovered requirements and open decisions

- [Merged PR #24](https://github.com/Lilmun02/Fameverse-Live-/pull/24) and the
  shipped native mission definitions identify eight required checks:
  save your profile, browse Home, explore Discover, load another public creator
  profile, follow **or** unfollow, join and exit a creator's Live, send a Live
  comment, and view a Story. Gift and co-host checks are optional. No payout,
  buying, referrals or staff actions are required. A legitimately earned badge
  is permanent and separate from Appreciation.
- Owner instructions say the badge requires both completion and signing within
  seven days, with no badge grace period. This is not the existing seven-day
  legal notice plus three-day grace period. The badge clock anchor and whether
  missions may finish after the window were not recovered. Existing signed
  `2026-10` records remain intact; no revision bump.
- The historical Google Form is not replacement consent. The [Nov 29 draft](https://github.com/Lilmun02/Fameverse-Live-/blob/docs/policy-modernization-nov29/docs/review/POLICY_MODERNIZATION_DRAFT.md)
  explicitly requires final approval and is not effective. Await approved text
  and revision.
- Backend-confirmed profile saves, follow/unfollow mutations, and Story views
  can earn mission credit in the isolated candidate. Navigation events do not
  establish browsing or rendering; the Live comment client uses a broadcast and
  Live completion needs trustworthy session evidence. The five other required
  checks and both optional checks remain unverified by the server. Unverified
  legacy credit remains visible but cannot authorize a new First Verse award.
  Existing awards stay intact. Do not deploy the partial gate: new automatic
  awards are on hold.
- The private Inbox reads account-scoped notices even when optional system
  alerts are off. The native Inbox opens the real account preference and
  suppresses stale private content on an account change. Opt-in alone does not
  register or dispatch APNs/FCM notifications or mean the OS granted permission.
  Device push still needs an approved transport, signing/configuration, token
  lifecycle, dispatch, and physical-device QA.
- Appreciation is staged as an operator-only award with an explicit approval
  reference and a private, idempotent Inbox notice. The reference is an audit
  field, not proof of approval. No real recipient is selected. Only verified
  owner approval and an explicitly verified recipient can authorize a real use.
- Settings retains existing backend controls. Account confirmation is bound
  to its original account; all four legal documents and existing Live
  Preferences have executable regression coverage. Safe OTA paths are unchanged.

## Rehearsal and rollback

Run the GitHub recovery workflow's Node/PGlite test command with the pinned
`@electric-sql/pglite@0.6.1`. The suite builds isolated synthetic databases
and uses no project credentials. It exercises real candidate SQL, role grants,
uniqueness, award/Inbox atomicity and preservation of earlier consent and
acknowledgment data. The baseline fixtures are scoped, not a restored full
Supabase production schema or a concurrency/load rehearsal.

The First Verse fixture rehearses loading the old function in a transaction
and cancelling it, verifying unchanged committed progress and Inbox and that
the hardened RPC stays active. This proves interface/transaction compatibility
only. Restoring the old RPC on a live system would re-enable self-reported
credit and is not a safe live rollback. A live rollback plan must keep new
awards disabled and retain existing data. The Appreciation fixture separately
rehearses disabling its operator procedure and reverting only new-message copy
without deleting awards, notices or the audit. Do not drop historical records.

The workflow deliberately does not sign, release or contact a production
database. Signed Android/iOS builds and owner-device checks remain release gates.
