# DOT-012 registration gate — CTO review / CEO approval required

Read-only Supabase catalog verification on 2026-12-27 found zero registered
rows for the eight approved names. Four legacy cinematic gifts remained active.
The isolated PWA integrates the eight actual thumbnails in the normal tray.
Their IDs are null and Send is disabled until the authenticated active catalog
contains the exact approved name, denomination and canonical media URL, with
one unique backend ID per gift. No separate preview or fabricated receipt.

The adjacent SQL is a review-only, rollback-bound template, not an applied
migration. CTO must choose/verify durable catalog IDs and the order before CEO
authorizes a migration. No source file ID is presumed to be a backend ID.
The required canonical URL scheme is the existing fameverse.app origin and
exact locked /gifts/*.webm path. Production currently is not this preview:
verify hosting, hashes and native compatibility before approving registration.
Check real media availability and audio/alpha on both phones. If another
approved hosting origin is required, review the exact mapping before changing
the allowlist. Do not register protected Vercel preview URLs as production media.

No change to coin deductions, revenue split, wallet, payout, gift history,
RLS, existing RPC contracts or other engineers' branches. Verify active
catalog rows after authorized registration, test CEO-only transaction eligibility
with existing authorization, then complete physical host/viewer acceptance.

## Reopened acceptance review — 2026-12-28 UTC

Read-only catalog verification still finds no active rows for the eight new
assets. A HEAD of the canonical `/gifts/amethyst_rose.webm` returned HTTP 404:
the preview asset is not evidence of production media availability. The
registration template remains unapplied. A CTO-approved hosting plan and
authoritative ID mapping are prerequisites, followed by explicit CEO approval.
Existing deployed three- and four-argument funded RPCs are authenticated,
reject self-send, keep staff promotional funding separate, and the four-
argument RPC verifies the current co-host lease. The API route now delegates
ordinary eligible sends to these same RPCs; CEO self-testing still uses the
existing separate RPC under exact CEO identity and staff-role checks. No
actual send, coin debit, registration or accounting mutation was performed.

## Legacy background investigation

Read-only probe of the exact active legacy catalog media (no modifications).
All four are H.264/yuv420p videos with full-frame artwork, no alpha channel.
A decoded frame at 2 seconds shows the scene is encoded into every pixel,
not injected by the PWA CSS. Welcome has a complete purple village scene;
Ember has an opaque storm/landscape and engraved title. Removing those
backgrounds without the transparent master would remove approved art.
The PWA has no background, box, underline, or pre-decode rectangle; the sender
label belongs below the original animation. Do not color-key, crop, mute or
replace the source as a workaround. These asset-specific defects remain
REOPENED pending original transparent artwork or explicitly approved
replacement assets from the asset owner.

| Gift | Dimensions | Video duration (s) | Exact source SHA-256 |
| --- | --- | --- | --- |
| Welcome to Fameverse | 448x672 | 6.041667 | b822f4511d9ffc375600d0085b3858444f9339170b7d351263bb5c4ad0fcfcb9 |
| Ember Dragon | 720x1280 | 8.500000 | f13c84a31269ff06cc73f1807f1c3bc57a77e62ade88f500a236943a9be2c840 |
| Celestial Phoenix | 512x910 | 8.000000 | f75c6f8f95e4e1d5acbe3022e6f87c90122fc64709fdff8254354c67f790048c |
| Abyssal Leviathan | 512x910 | 15.041667 | b410092905ed3da56856a2ae48c0b1d234f9301f008c7fcbe7034aa86bea7650 |

Phone acceptance must verify no visible QA labels; registered sends use the
normal Send control; solo hosts only browse unless authorized CEO testing;
eligible viewers and co-hosts can send; tray scroll, close, reopen and custom
quantity survive the keyboard; sender below artwork; audio plays once; queue
advances once. Use actual iPhone and Android, not browser emulation. Never
spend real coins merely to prove a test; any real test transaction must be
authorized and backed by a verified registration.
