# CTO gift handover — inactive staging only
Run `python -m unittest -v` in this directory, then
`python stage.py /path/to/Fameverse_Live_Gift_Handover.zip` to generate a draft
matching the original handover manifest after streaming SHA-256 verification.

`drafts-dec23.json` is the verified offline staging record, not a live catalog.
All 8 drafts have no assigned backend ID, no approved price, inactive status,
and CEO-review-only intent. The proposed price is source metadata only.
`source_id` and `source_manifest_coins` exactly preserve the package manifest
ID and coin denomination; the raw manifest SHA-256 pins the source bytes.
These are not backend catalog IDs or an activated price. The separate
`catalog_id` and `approved_coins` remain null until authoritative reconciliation.
No assets are served publicly, no database writes or uploads are performed,
and the runtime gift catalog and standalone/native gift engines are untouched.

Before integration: reconcile each draft to the existing authoritative catalog
or obtain an approved new ID and price, upload original assets to the approved
private storage, verify ownership/permissions, and test transparency, audio,
and queue behavior on both platforms. Do not use the iPhone checkerboard preview
as the live animation. Dot owns playback; CTO owns catalog and staging.
