# Build 48 physical acceptance handoff

Status: OPEN until the owner records both device results. Use the exact recovery
commit named in the corresponding green GitHub run. These are test instructions,
not release approval. GitHub recovery CI is not a signed build.

## Before the run

1. Record candidate Git SHA, CI run, Codemagic run, package or bundle ID, binary
   version/build, signing/distribution track and (if testing OTA) Shorebird
   release/track and current patch. Record device model and OS separately for
   Android and iPhone. Verify the exact SHA in the binary's build evidence.
2. Use approved test accounts and isolated environment only. Do not apply
   migrations to production, issue real recognition awards, publish patches,
   or change app signing without explicit authorization.
3. Confirm the approved integration branch and artifact workflow with the owner.
   Do not repurpose a protected workflow to accept a different commit. A
   similarly numbered TestFlight/Play build isn't proof of candidate identity.

## Bug Spray: same scenarios on both platforms

| Area | Required observation |
| --- | --- |
| Policy | On a verified signed account for the current revision, cold launch, background/resume and reopen Inbox without a repeated acceptance prompt or a new signature timestamp. In a test account with no signature, verify server phase, supported limited access and accurate error handling offline. Switch accounts during a submission; never show or save the other account's decision. Do not approve a draft as replacement. |
| First Verse | In isolation, verify a real profile change, successful follow or unfollow and another creator's Story each credit once; repeat, deny and roll back actions. No credit for an unchanged profile. Do not treat the five unsupported mission proofs or the unresolved award clock as passing. |
| Settings and Inbox | Account and Security can confirm, fail and retry sign-out without changing a replacement session. Open Safety and Legal documents; verify notification opt-in persists separately from account-private Inbox receipts; verify live preferences persist without affecting an in-progress session. |
| OTA | With a compatible test binary, background during the status request and pre-download check, then resume. No stale prompt, spontaneous download, process kill or interruption of an active room/transaction. Only an approved already-staged test patch may be tried. |
| Camera and co-host | Try permission denial, retry, then allow. As host and guest on two test accounts, flip lenses repeatedly, toggle camera/mic, join and leave co-host, and end the room. Record rejoin and remote audio/video recovery. Observe black frames, stale preview, duplicate participants and unreleased camera/mic. |
| Rankings | Use the test environment around 00:00 UTC daily and Sunday 00:00 UTC weekly. Verify displayed countdown, new period refresh, and no creator rank/score movement from follow or unfollow alone. |
| Gifts | In a no-real-money test flow, send repeated and concurrent gifts. Observe sender/avatar, duration, single audio track, sequencing and deduplication. Do not change assets or payment/provider configuration to make this check pass. |
| Performance | Compare the previous approved build and candidate on the same device, brightness, network and repeatable idle/Live/co-host scenarios. Record run length, battery percentage start/end, stalls and available OS thermal warnings or profiling output. Source changes alone do not establish a temperature or battery win. |

## Regression Lock

Record one scenario per row: candidate SHA, device/OS, role, test conditions,
expected/observed result and evidence link. Redact credentials and private
account data. Green CI plus an isolated patch is a FIX_CANDIDATE, not LOCKED.
Missing or failing device evidence is OPEN, or REOPENED if the same scenario
previously passed physical acceptance on an accepted build. Do not publish or
merge when any required gate is open.
