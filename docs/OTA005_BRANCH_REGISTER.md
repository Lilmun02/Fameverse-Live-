# OTA 005 — recovery branch register

## Active entry point

`cleanup/ota005-build-setup` is the configuration-only cleanup candidate.
It starts from `7c32a536e82de91cd59e4ee373bf95a949851936` (PR #185) without modifying product source.

Codemagic reads the repository-root `codemagic.yaml` on the chosen branch.
In Apps > Fameverse Live, select the cleanup branch and use Check for
configuration file if the dashboard has not detected it. In Start new build,
select the branch and one of the two displayed workflows:

| Workflow display name | Stable workflow ID |
| --- | --- |
| Android - Validate | android-validation |
| iPhone - Validate | ios-validation |

These workflows are manual, validation only. They do not use signing secrets,
Shorebird publication, or store upload. New sequential repair branches use
`repair/ota005-<single-defect>`, inheriting the same workflow IDs.
The existing physical acceptance and publication authorization gates still apply.

## Preserved sources (verified before cleanup)

| Branch | Commit | Disposition |
| --- | --- | --- |
| recovery/ota005-android-live-viewer-dec04 | 7c32a536e82de91cd59e4ee373bf95a949851936 | Preserve; PR #185, unverified repair candidate |
| recovery/ota005-live-gift-playback-dec04 | 9fd2561272471523e4d8ca1f9660a685864ba348 | Preserve; gift recovery ancestor |
| recovery/ota005-profile-layout-dec04 | a8725431462ad017be8d49db5f4a94703404add0 | Preserve; separate profile work |
| ota/ios-005-profile-dec04 | eb92d0916c4aba2e6b7594905113450f731529f9 | Preserve; iOS published baseline |
| ota/android-005-profile-dec04 | af3a40bb2267356cdcb9176daa5c499c9aaeebca | Preserve; Android published baseline |
| recovery/ota005-android-live-viewer-dec04-clean | 2a032701c2ffc6d00ce6d80c49712bcb363124c7 | Review for retirement; not a validation target |

Historical workflows remain recoverable via the original branches and Git history.
Do not delete a branch with unique changes or an active PR. Do not merge or publish
until its actual source, CI, and owner approval have been verified. No changes to
other OTA versions, PWA, payments, or production are included.
