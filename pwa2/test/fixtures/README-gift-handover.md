# Gift handover playback QA

Ordinary unit and browser regressions do not depend on private assets. The
gift-handover browser suite always runs the generated test-pattern receipt and
host receipt-order checks (no transaction or outbound service access). The
additional owner-asset gate runs only with a local copy of the delivered
Amethyst Rose WebM, verified by its exact SHA-256 against the handover manifest.

From pwa2, using locally installed Playwright, ffmpeg/ffprobe and Chromium:

```sh
CHROMIUM_PATH=/path/to/chromium FAMEVERSE_GIFT_QA_WEBM=/private/amethyst_rose.webm \
  node --test --test-concurrency=1 test/browser/gift-handover.test.mjs
```

For the optional private gate, Python with Pillow is also required to measure
alpha compositing pixels. Do not copy owner media into GitHub, static/public
assets or a Vercel preview. This test proves local Chromium decoding of the
original clip, not iPhone Safari alpha support or an activated catalog. The
approved iPhone preview MP4 has no alpha; do not substitute it as a live
overlay. Catalog activation still needs the approved ID and price for each
inactive draft, plus verified access to authorized storage and backend
permissions; no database/payment/storage write is part of this repair.
