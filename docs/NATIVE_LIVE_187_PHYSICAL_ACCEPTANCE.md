# Issue 187 native Live physical acceptance

Status: pending on both devices. CI and widget geometry are not physical signoff.
Compare the actual Live room against the owner-approved
`Fameverse-live-corrected.html` (December 11, 2026), not a rendered mock, a
design editor canvas, or the old saved placement percentages in isolation.
Record the code SHA, build identifier, device, OS, width, viewer/host account
role, and screenshot or recording for every row. Use an isolated QA room,
test-only media and authorized QA accounts. Do not use real money or
production deployment for acceptance.

| Check | Signed Android | Signed iPhone |
| --- | --- | --- |
| Host identity is compact; a long name truncates. Follow stays inside the viewer's host bubble and is not shown as a host self-follow control. | Pending | Pending |
| The separate trophy/Ranks opens the real ranks sheet below the creator identity. Tapping it does not follow or open the creator profile. | Pending | Pending |
| Viewers, FameTaps and Close stay horizontally aligned in the upper right/safe area. Tap each; verify the correct role-specific page or close behavior and no overlap. | Pending | Pending |
| Up to three actual top supporters beside the creator; the sheet opens from bottom and lists all actual room gifters. Verify late join and reconnect. | Blocked: room-wide ranked supporter source to verify | Blocked: room-wide ranked supporter source to verify |
| Long chat wraps without covering composer/actions; keyboard in/out; live transport survives role swap or reconnect. Rose, Gift and F controls retain authorized actions. | Pending | Pending |
| Solo host may browse but not send; eligible viewers or co-hosts keep existing send ability. Private QA gifts stay restricted to the two authorized accounts. | Pending | Pending |
| Swap host and viewer across devices: same gift color, no underline/background, intact sender label, audio and timing. Rapid/duplicate receipts play once in sequence. | Pending | Pending |

Relevant Flutter regressions: `live_rank_trigger_parity_test.dart`,
`gift_role_rendering_regression_test.dart`, `gift_tray_role_permissions_test.dart`,
`gift_playback_accuracy_test.dart`, and `live_v2_release_contract_test.dart`.
This follow-up changes identity geometry only; it does not replace the room's
real support/gift data source, view/tap transport, or permission rules.
