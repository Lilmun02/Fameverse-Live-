# Isolated Live layout browser test

From `pwa2/`, install the existing app dependencies (`npm install`) and provide a separate Playwright installation and a Chromium executable. For example:

```sh
npm install --prefix /tmp/fameverse-visual-test playwright
NODE_PATH=/tmp/fameverse-visual-test/node_modules \
  CHROMIUM_PATH=/usr/bin/chromium \
  LIVE_EVIDENCE_DIR=/tmp/fameverse-live-evidence \
  node --test test/browser/live-layout.test.mjs
```

This test is separate from `npm test` and the GitHub preflight. It uses local fixture data, mocked SDK/co-host state and Chromium's fake camera, and blocks external network requests. The generated screenshots do not demonstrate real streams, backend integration or physical-device acceptance. Do not use real accounts or production data in the fixtures.
