#!/usr/bin/env bash
set -euo pipefail

# Accept Codemagic's Start new build UI or API for validation only.
# Publishing workflows have separate owner-approval gates.
: "${CM_BRANCH:?BLOCKED: branch missing}"
: "${CM_COMMIT:?BLOCKED: commit missing}"
case "$CM_BRANCH" in
  cleanup/ota005-build-setup|repair/ota005-*)
    ;;
  *)
    echo "BLOCKED: branch outside OTA 005 recovery validation."
    exit 1
    ;;
esac
case "${FAMEVERSE_OTA_STAGE:-}" in
  android-dry-run|ios-dry-run)
    ;;
  *)
    echo "BLOCKED: validation-only stage required."
    exit 1
    ;;
esac
test "$(git rev-parse HEAD)" = "$CM_COMMIT" || {
  echo "BLOCKED: checked-out source differs from selected commit."
  exit 1
}
echo "Validated source: $CM_BRANCH@$CM_COMMIT"
echo "No publication, release registration, or signing is authorized."
